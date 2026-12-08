# Builds the dedicated server as a Bun AOT executable, as the release workflow does, and runs it.
FROM eclipse-temurin:25-jdk-jammy@sha256:43d6f1775a0660b561c1c42edfdf8538a89672a040961acb3730c3ccc53c53de AS temurin-jdk

# Bun only compiles the executable; pnpm installs. The release workflow compiles with Bun's canary too.
FROM oven/bun:canary@sha256:d5561576beb0c752ff294c1d86a619f43e16bf4c508edfbc33fcb0d991a55d6c AS bun

FROM node:26-slim@sha256:0266f6c9d930c7e62881a56f737231ea23fc02b0e96703da0784a09032f71389 AS builder

COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun

COPY --from=temurin-jdk /opt/java/openjdk /opt/java/openjdk

ENV JAVA_HOME=/opt/java/openjdk
ENV PATH="${JAVA_HOME}/bin:${PATH}"

WORKDIR /app

# Java 26.3's data pack generator and dumper need a JDK 25.
RUN java --version && javac --version

# Node 25 and later no longer ship Corepack, so install the pnpm that `packageManager` pins.
COPY package.json ./
RUN npm install --global "$(node -p "require('./package.json').packageManager")"

COPY . .

# `supportedArchitectures` in `pnpm-workspace.yaml` installs the native binaries of every
# platform, which is 3 GB of `node_modules` that this image never runs. The image installs only
# its own platform's. pnpm checks the install before each `pnpm run` and would reinstall every
# platform to match the workspace setting, so that check is off for the build.
ENV pnpm_config_verify_deps_before_run=false

# The overworld generator reads Java's worldgen data from `node_modules/.cache/jsprismarine`, and
# without it the server cannot build the default world. `ensure:worldgen` fails the build rather
# than ship an image that cannot start. The server jar it generates the data from is not needed
# at run time, so it is removed.
RUN pnpm install --frozen-lockfile --os linux --cpu "$(node -p process.arch)" --libc glibc \
    && pnpm --filter @jsprismarine/bedrock-data run generate \
    && pnpm --filter @jsprismarine/bedrock-data run ensure:worldgen \
    && rm -rf node_modules/.cache/jsprismarine/java-server \
    && pnpm run server:build

# build-aot.mjs bakes the build metadata into the executable, and set-build-metadata.mjs writes it
# as the release workflow does. `.git` stays out of the build context, so the commit is an argument:
# `docker build --build-arg GIT_SHA="$(git rev-parse HEAD)" .`
ARG GIT_SHA=0000000000000000000000000000000000000000

# `--aot` compiles for the platform it runs on, so the target follows the image's architecture.
RUN GITHUB_SHA="$GIT_SHA" BUILD_TYPE=release \
       RELEASE_VERSION="$(node -p "require('./packages/server/package.json').version")" \
       node .github/scripts/set-build-metadata.mjs > /tmp/build-metadata.env \
    && set -a && . /tmp/build-metadata.env && set +a \
    && node .github/scripts/build-aot.mjs "bun-linux-$(node -p process.arch)" dist/prismarine \
    && chmod +x dist/prismarine

FROM debian:trixie-slim@sha256:8aa5a7bf5a1955bddbe7d74fcdd0b91ab30e74362a8b73af672b0481b35b44a0 AS runtime

# The executable downloads Bedrock data over HTTPS on first run.
RUN apt-get update \
    && apt-get install --yes --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home --uid 1000 prismarine \
    && mkdir /data \
    && chown prismarine:prismarine /data

COPY --from=builder --chmod=755 /app/dist/prismarine /usr/local/bin/prismarine

ENV JSP_DIR=/data
# The executable unpacks its embedded data and caches downloads here, which keeps them on the volume.
ENV XDG_CACHE_HOME=/data/.cache
# Containers never get the terminal UI, even when run with -it; stdin lines are commands.
ENV JSP_NO_TUI=1

USER prismarine
WORKDIR /data
# server-port: UDP for RakNet and NetherNet, TCP for NetherNet's signaling. server-portv6: UDP for
# RakNet over IPv6. java-port: TCP for Java Edition clients.
EXPOSE 19132/udp 19132/tcp 19133/udp 25565/tcp

# The executable runs as PID 1 so SIGTERM reaches the server, which saves the world before it exits.
CMD ["/usr/local/bin/prismarine"]

