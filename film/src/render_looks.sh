#!/bin/sh
# All stills and motion tests for gate 2, two threads, about 20 minutes.  sh render_looks.sh
cd "$(dirname "$0")"; export LOOKS_THREADS=2 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
for l in plate engraving mist; do
  python3 looks.py ../frames/wave_shot.npz still $l 62 3840 ../frames/$l.png
  python3 looks.py ../frames/wave_shot.npz film $l ../frames/$l.mp4 1920 18
done
