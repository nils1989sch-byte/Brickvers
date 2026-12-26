set -eu
g++ -std=c++17 -O3 -ffast-math art/actors.cpp -o scratch/actors
for t in 0 1 2 3 4 5; do
 size=2816x2640
 if [ "$t" = 0 ]; then size=5632x2816; fi
 scratch/actors $t | convert -size $size -depth 8 rgba:- -quality 91 game/assets/a$t.webp
done
