---
'@jsprismarine/native-library': patch
---

An install now tries a native library's download up to four times, waiting a little longer each time, when GitHub answers with a server error, a rate limit, a status outside HTTP's range or a dropped connection. One failed download used to leave the machine without the library. A missing build is not tried again.
