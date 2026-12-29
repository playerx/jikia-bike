#!/bin/sh
# Run Blender headless with the system Python (mise's Python lacks _ctypes) and software OpenGL for EEVEE.
# usage: blender/run.sh script.py [-- args...]
CLEAN=$(printf '%s' "$PATH" | tr ':' '\n' | grep -v mise | paste -sd:)
exec env PATH="$CLEAN" LIBGL_ALWAYS_SOFTWARE=1 blender -b --python "$@"
