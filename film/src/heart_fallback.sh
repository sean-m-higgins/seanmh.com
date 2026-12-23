#!/bin/sh
# The ordinary film for browsers that cannot draw it live: 1280 wide, coarser fixed grain, 2.8 Mbit/s. sh heart_fallback.sh <scratch dir>   (about 10 min, two threads)
export LOOKS_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1; T=$1
python3 heart.py fallback 0 400 $T/h1.mkv & python3 heart.py fallback 400 816 $T/h2.mkv; wait; printf "file '$T/h1.mkv'\nfile '$T/h2.mkv'\n" > $T/h.txt
for q in 1 2; do ffmpeg -v error -y -f concat -safe 0 -i $T/h.txt -c:v libx264 -preset slower -b:v 2800k -x264-params "aq-mode=1:aq-strength=0.8:chroma-qp-offset=-6:psy-rd=0.4,0:deblock=-1,-1" -maxrate 7000k -bufsize 14000k -pass $q -passlogfile $T/hp -threads 2 -pix_fmt yuv420p -movflags +faststart ../frames/heart_fallback.mp4; done; echo finished
