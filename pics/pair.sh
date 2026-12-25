G=src/games/grand-ressort
mv src src-b; mv pics/src-a src-a; cp -r dist dist-b
ln -s src-a src 2>/dev/null; rm src; cp -r src-a src; npx vite build > /dev/null 2>&1; mv dist dist-a; rm -rf src
ls dist-a dist-b | head -30
use() { rm -rf src dist; cp -r src-$1 src; cp -r dist-$1 dist; }
for i in 1 2 3 4; do for s in a b; do use $s; cp pics/hand-time.test.ts $G/hand-time.test.ts; SIDE=$s npx vitest run $G/hand-time | grep "TIME\|rror"; rm $G/hand-time.test.ts; SIDE=$s npx playwright test --project=games -g "full round.*nuit-des-huit-bras" 2>&1 | grep "ROUND\|only shown [0-9]\|passed\|failed"; done; done
