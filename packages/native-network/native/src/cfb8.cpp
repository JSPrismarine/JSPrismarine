// AES-128 in CFB8 mode, the stream cipher a Java Edition connection runs once its login agrees on
// a secret. Bun's node:crypto has no aes-128-cfb8, and AES written in JavaScript costs a few
// hundred operations for every byte sent, so the server runs it here, in the TLS library the
// rest of this library already links, which uses the CPU's AES instructions where it has them.
#include "jsp_native_network.h"

#include <cstring>
#include <map>
#include <memory>
#include <mutex>

#if defined(JSP_TLS_OPENSSL)
#include <openssl/evp.h>
#else
#include <mbedtls/aes.h>
#endif

namespace {

constexpr int32_t KEY_BYTES = 16;

struct Cfb8 {
	bool encrypt = true;
#if defined(JSP_TLS_OPENSSL)
	EVP_CIPHER_CTX *context = nullptr;
	~Cfb8() { EVP_CIPHER_CTX_free(context); }
#else
	mbedtls_aes_context context{};
	// The register, which mbedtls_aes_crypt_cfb8 shifts each byte through.
	unsigned char iv[KEY_BYTES]{};
	Cfb8() { mbedtls_aes_init(&context); }
	~Cfb8() { mbedtls_aes_free(&context); }
#endif
	Cfb8(const Cfb8 &) = delete;
	Cfb8 &operator=(const Cfb8 &) = delete;
};

// Never destroyed, so a cipher deleted while the process exits does not race a static destructor.
std::mutex &ciphersMutex = *new std::mutex;
std::map<int32_t, std::unique_ptr<Cfb8>> &ciphers = *new std::map<int32_t, std::unique_ptr<Cfb8>>;
int32_t nextHandle = 1;

} // namespace

extern "C" JSP_EXPORT int32_t jsp_cfb8_create(const uint8_t *key, const uint8_t *iv, int32_t encrypt) {
	if (key == nullptr || iv == nullptr) return JSP_ERR_INVALID;
	auto cipher = std::make_unique<Cfb8>();
	cipher->encrypt = encrypt != 0;
#if defined(JSP_TLS_OPENSSL)
	cipher->context = EVP_CIPHER_CTX_new();
	if (cipher->context == nullptr ||
	    EVP_CipherInit_ex(cipher->context, EVP_aes_128_cfb8(), nullptr, key, iv, cipher->encrypt ? 1 : 0) != 1)
		return JSP_ERR_FAILURE;
#else
	// CFB runs the block cipher forward both ways, so decryption takes the encryption key too.
	if (mbedtls_aes_setkey_enc(&cipher->context, key, KEY_BYTES * 8) != 0) return JSP_ERR_FAILURE;
	std::memcpy(cipher->iv, iv, KEY_BYTES);
#endif
	std::lock_guard<std::mutex> lock(ciphersMutex);
	const int32_t handle = nextHandle++;
	ciphers.emplace(handle, std::move(cipher));
	return handle;
}

extern "C" JSP_EXPORT int32_t jsp_cfb8_update(int32_t handle, uint8_t *data, int32_t size) {
	if (data == nullptr || size < 0) return JSP_ERR_INVALID;
	Cfb8 *cipher;
	{
		std::lock_guard<std::mutex> lock(ciphersMutex);
		auto found = ciphers.find(handle);
		if (found == ciphers.end()) return JSP_ERR_INVALID;
		cipher = found->second.get();
	}
	// One cipher is only ever used by the thread that runs its connection, and only that thread
	// deletes it, so the cipher is not locked while it runs.
	if (size == 0) return 0;
#if defined(JSP_TLS_OPENSSL)
	int written = 0;
	if (EVP_CipherUpdate(cipher->context, data, &written, data, size) != 1 || written != size)
		return JSP_ERR_FAILURE;
#else
	// Each step reads its input byte before writing the output byte, so the update runs in place.
	if (mbedtls_aes_crypt_cfb8(&cipher->context, cipher->encrypt ? MBEDTLS_AES_ENCRYPT : MBEDTLS_AES_DECRYPT,
	                           static_cast<size_t>(size), cipher->iv, data, data) != 0)
		return JSP_ERR_FAILURE;
#endif
	return size;
}

extern "C" JSP_EXPORT int32_t jsp_cfb8_delete(int32_t handle) {
	std::unique_ptr<Cfb8> cipher;
	{
		std::lock_guard<std::mutex> lock(ciphersMutex);
		auto found = ciphers.find(handle);
		if (found == ciphers.end()) return JSP_ERR_INVALID;
		cipher = std::move(found->second);
		ciphers.erase(found);
	}
	return 0;
}
