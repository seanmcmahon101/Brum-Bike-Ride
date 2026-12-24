# bash dev/phone-bench-all.sh <name> ["extra query"]   The start and the views side by side, about a minute.
o=dev/out/phone; mkdir -p $o; q="${2:-}"
node dev/turn.mjs node dev/phone-bench.mjs -load -q "$q" > $o/$1-load.txt 2>&1 &
node dev/turn.mjs node dev/phone-bench.mjs -v square,newstreet,colmore,aston -q "$q" -o $o/$1- > $o/$1-a.txt 2>&1 &
node dev/turn.mjs node dev/phone-bench.mjs -v erdington,sutton,ladywood -q "$q" -o $o/$1- > $o/$1-b.txt 2>&1 &
wait; cut -c1-900 $o/$1-load.txt $o/$1-a.txt $o/$1-b.txt
