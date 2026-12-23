#!/usr/bin/env bash
# Makes `node` resolve to the Node 26 install even when the image's Node 22 is
# earlier on PATH, and points `java` at the JDK 25 install.
set -euo pipefail
[ ! -d '/agent/repos/JSPrismarine' ] || cd '/agent/repos/JSPrismarine' || exit $?

if [ -x /usr/local/bin/node ]; then
    if [ -d /usr/local/cargo/bin ]; then
        sudo ln -sfn /usr/local/bin/node /usr/local/cargo/bin/node
        [ -x /usr/local/bin/npm ] && sudo ln -sfn /usr/local/bin/npm /usr/local/cargo/bin/npm
        [ -x /usr/local/bin/npx ] && sudo ln -sfn /usr/local/bin/npx /usr/local/cargo/bin/npx
        [ -x /usr/local/bin/pnpm ] && sudo ln -sfn /usr/local/bin/pnpm /usr/local/cargo/bin/pnpm
    fi
    if [ -e /exec-daemon/node ]; then
        sudo ln -sfn /usr/local/bin/node /exec-daemon/node
    fi
fi

if [ -x /opt/java/jdk-25/bin/java ]; then
    sudo ln -sfn /opt/java/jdk-25/bin/java /usr/local/bin/java
    sudo ln -sfn /opt/java/jdk-25/bin/javac /usr/local/bin/javac
fi
