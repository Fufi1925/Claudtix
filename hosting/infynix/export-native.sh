#!/bin/sh
set -eu
mkdir -p /cloudtix-meta
apk info --installed --no-network -v > /cloudtix-meta/packages.txt
cp /etc/apk/repositories /cloudtix-meta/repositories.txt
# Dereference aliases here, in the isolated builder. The user installer accepts
# regular files/directories only; it never extracts arbitrary tar links.
tar --hard-dereference -C / -chzf /out/native-musl-x86_64.tar.gz \
    lib usr/lib usr/bin/node usr/bin/ffmpeg usr/bin/ffprobe usr/bin/ld \
    usr/bin/objdump usr/share/fonts usr/share/icu cloudtix-meta
