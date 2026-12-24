# bash dev/look-both.sh <name> <view> [views]   The same still pictures from the build on 5297 (the old one, above) and on 5299 (below), as dev/out/phone/<name>.jpg.
n=$1; shift; o=dev/out/phone; rm -f $o/lo-[0-9].jpg $o/ln-[0-9].jpg
OLD=1 BASE=http://127.0.0.1:5297/ timeout 100 node dev/turn.mjs node dev/look.mjs $o/lo.jpg "$@" & timeout 100 node dev/turn.mjs node dev/look.mjs $o/ln.jpg "$@" & wait
../brum-bike/.venv/Scripts/python.exe $o/cmp.py $# $n.jpg
