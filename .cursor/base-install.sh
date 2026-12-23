#!/usr/bin/env bash
# Installs the Node, pnpm and JDK versions this repository needs. The default
# Cloud Agent image ships Node 22 and JDK 21; `package.json` requires Node
# 26.4 or newer, and world generation needs a JDK 25 or newer.
set -euo pipefail
[ ! -d '/agent/repos/JSPrismarine' ] || cd '/agent/repos/JSPrismarine' || exit $?

script_dir=$(cd "$(dirname "$0")" && pwd)
cd /tmp

NODE_VERSION=26.15.1
NODE_SHA256=382e7f8a496c242fcfa2063d23d7904cb5b0629a6cb059e26548f047511e41ae
JDK_SHA256=760f91b22c3efc9bd1b64ff950598231be82928cc807e30691a0e7a2995a62c0
PNPM_VERSION=$(node -p "require('./package.json').packageManager.replace(/^pnpm@/, '')")

if ! /usr/local/bin/node -v 2>/dev/null | grep -qx "v${NODE_VERSION}"; then
    curl -fsSL "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-x64.tar.xz" -o node.tar.xz
    echo "${NODE_SHA256}  node.tar.xz" | sha256sum -c
    sudo tar -xJ -C /usr/local --strip-components=1 --no-same-owner -f node.tar.xz
    rm -f node.tar.xz
fi

# Node 25 and later no longer ship Corepack, so install the pnpm that
# `packageManager` pins.
sudo /usr/local/bin/npm install --global --allow-scripts=pnpm "pnpm@${PNPM_VERSION}"

if ! /opt/java/jdk-25/bin/java -version 2>&1 | grep -q 'version "25'; then
    curl -fsSL "https://github.com/adoptium/temurin25-binaries/releases/download/jdk-25.0.5.1%2B2/OpenJDK25U-jdk_x64_linux_hotspot_25.0.5.1_2.tar.gz" -o jdk.tar.gz
    echo "${JDK_SHA256}  jdk.tar.gz" | sha256sum -c
    sudo mkdir -p /opt/java
    sudo tar -xz -C /opt/java -f jdk.tar.gz
    rm -f jdk.tar.gz
    extracted=$(find /opt/java -mindepth 1 -maxdepth 1 -type d -name 'jdk-25*' | head -n 1)
    sudo ln -sfn "$extracted" /opt/java/jdk-25
fi

sudo ln -sfn /opt/java/jdk-25/bin/java /usr/local/bin/java
sudo ln -sfn /opt/java/jdk-25/bin/javac /usr/local/bin/javac

bash "$script_dir/start.sh"
