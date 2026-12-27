#!/bin/bash
# Builds the app's own code for this computer with the pretend camera: ./sim.sh <out folder>
set -e; unset JAVA_TOOL_OPTIONS; O=$(realpath -m "$1"); cd "$(dirname "$0")"; mkdir -p "$O/c"; J=$(dirname "$(readlink -f "$(command -v javac)")")/../include
gcc -shared -fPIC -O2 -g -DSIM -I"$J" -I"$J/linux" ../native/usb.c sim.c -o "$O/libusbcam.so" -lpthread
C=../src/com/oddlyinc/usbcam; javac -d "$O/c" $C/{Usb,Uvc,Jpeg,Controls,Cam,Server}.java com/oddlyinc/usbcam/Sim.java
[ -f "$O/720.bin" ] || python3 film.py "$O/720.bin" 1280 720 240; [ -f "$O/360.bin" ] || python3 film.py "$O/360.bin" 640 360 240; [ -f "$O/mixed.bin" ] || python3 film.py "$O/mixed.bin" 1280 720 240 mixed; echo built
