/**
 * The pictures, all ours, drawn by hand: one letter for a tile, a point for a tile that stays out; the end of a line may be left out. The
 * letter above each one is the tone of what stays out, once the picture is shown. Their names are in texts.ts, in the same order.
 * r red, o orange, y yellow, g green, d dark green, b blue, c sky, n brown, k ink, w white, p pink, v violet, s grey, e sand.
 */
const drawn = (text: string): readonly string[] => text.trim().split('\n\n');

/** Five by five. */
export const SMALL = drawn(`
e
.r.r
rrrrr
rrrrr
.rrr
..r

c
..r
.rrr
rrrrr
.ebe
.ene

c
..w
..ww
.wwww
nnnnn
.nnn

c
.ggg
ggggg
.ggg
..n
..n

c
oo..o
oooo
okooo
oooo
oo..o

e
s...s
sssss
sgsgs
sssss
sspss

c
.p.p
ppypp
.p.p
..g
.gg

g
.rrr
rwrwr
rrrrr
..w
..w

v
.yyy
.y.y
.yyy
..y
..yy

c
.rrr
bbbbb
wbwbw
.bbb
..b

c
..v
.vvv
vvvvv
..n
.nn

v
y.y.y
yyyyy
yryry
yyyyy

k
.yyy
yy
yy
yy
.yyy

e
..g
.rgr
rrrrr
rrrrr
.rrr

e
.bbb
.bcb
bbbbb
bbbbb
.k.k

s
.www
wkwkw
wwwww
wwwww
w.w.w

g
oo.oo
ookoo
..k
ookoo
oo.oo

k
..o
..y
.www
.www
sssss

e
ssss
sssss
..n
..n
..n

c
..s
.sss
..s
s.s.s
.sss

c
.yy
oyy
.yyyy
.yyyy
..yy

e
..y
.yyy
.yyy
yyyyy
..o

e
.r.r
..r
bbrbb
bbrbb
bbrbb

c
.ppp
ppppp
nonon
.ono
..n

e
..g.g
g.g.g
ggggg
..g
..g

e
.kkk
.kkk
.rrr
kkkkk

e
.nn
.nn
.nnn
.nnnn
.kkkk

c
..r
.ryr
rryrr
.ryr
..s

v
..w
.www
.wbw
rwwwr
r.o.r

e
n
n
nnnnn
n...n
n...n

e
.yyy
yyyyy
..n
..n
.nnn

e
.g.g
..g
.ooo
.ooo
..o

c
....b
.bb.b
bbbbb
bkbbb
.bbbb

g
.w.w
.w.w
.www
.wkw
.www

k
nnnnn
nynyn
nnynn
nnnnn
.n.n

e
r.r.r
rrrrr
.rrr
..g
.gg

g
.kkk
krkrk
rrkrr
rkrkr
.rrr

c
.nnn
neeen
..e
.eee
.e.e

k
.sss
s...s
yyyyy
yykyy
yyyyy

c
nrrr
nrrrr
nrrr
n
n
`);

/** Ten by ten. */
/** On show from the first day: what a path leads to. It is no grid, and gives no answer away. */
export const SHOWN = 'c\nccccccoooo\ncwwcccoyyo\nwwwwccoyyo\nccccrccooo\nccccrrcccc\ncccwrrrccc\nccwwrrrrcc\nbbnnnnnnbb\nbdbnnnnbdb\nddbbddbbdd';

export const LARGE = drawn(`
e
s......s
ss....ss
ssssssss
sgssssgs
ssssssss..
sssppsss.s
.ssssss..s
.sssssssss
.ssssssss
.ss.ss.ss

c
....r..nn
...rrr.nn
..rrrrrnn
.rrrrrrrr
rrrrrrrrrr
.eeeeeeee
.ebbeenne
.ebbeenne
.eeeeenne
.eeeeenne

c
....n
....nw
....nww
....nwww
....nwwww
....nwwwww
....n
nnnnnnnnnn
.nnnnnnnn
..nnnnnn

k
...yyyyy
..yyyy
.yyyy
.yyy
.yyy
.yyy
.yyyy...y
..yyyyyyy
...yyyyy

g
...rrrr
..rwwrrr
.rrwwrrrr
rrrrrrwwrr
rwwrrrwwrr
rwwrrrrrrr
...eeee
...eeee
...eeee
..eeeeee

c
.........y
.oooo...yy
oooooo.yy
okoooooooo
oooooooooo
oooooooooo
oooooo.yy
.oooo...yy
.........y

e
.....n
....ngg
....ng
.rrrnrrr
rrrrrrrrr
rwrrrrrrr
rwrrrrrrr
rrrrrrrrr
.rrrrrrr
..rr.rr

c
...vv
.vvvv.vv
vvvvvvvvv
.vvyyyvvv
..vyyyvv
.vvyyyvvv
vvvvvvvvv
.vvvv.vv
...vv.g
......gggg

g
..ww..ww
..wp..wp
..wp..wp
..ww..ww
..wwwwww
.wwwwwwww
.wkwwwwkw
.wwwppwww
.wwwwwwww
..wwwwww

v
....ww
...wwww
...wwww
..wwbbww
..wwbbww
..wwwwww
.rwwwwwwr
rrwwwwwwrr
rr..oo..rr
....yy

c
....yy
....gg
...gggg
..gggggg
...gggg
..grgggg
.ggggggrg
ggggrggggg
....nn
....nn

e
.kkkkkkkk
kkkkkkkkkk
kk..kk..kk
kk..kk..kk
kkkkkkkkkk
.kkkkkkkk
..kk..kk
...kkkk
....kk

c
...yyyy
..yyyyyy
..ykyyky
...yooy
.yyyyyyyy
yyyyyyyyyy
yyyyyyyyyy
.yyyyyyyy
...yyyy
..oo..oo

g
bb......bb
bbb.kk.bbb
bccbkkbccb
bccbkkbccb
.bbbkkbbb
...bkkb
.bbbkkbbb
.bcbkkbcb
.bbb..bbb
..b....b

e
....rr
..rrrrrr
rrrrrrrrrr
rrrrrrrrrr
r..r.nr..r
.....n
.....n
.....n
..n..n
..nnnn

c
...rrrr
..rccrcr
.rrccrccr
rrrrrrrrrr
yrrrrrrrrr
rrrrrrrrrr
.kkk..kkk
.kwk..kwk
.kkk..kkk

k
....y
...yoy
...yoy
....y
...www
...www
...www
...www
.sssssss
..sssss

e
...s.s
..s.s
...s.s
bbbbbbbb
bbbbbbbbbb
bbbbbbbb.b
bbbbbbbb.b
bbbbbbbbbb
.bbbbbb
bbbbbbbb

c
...sss
...s.s
...sss
.sssssss
....s
ss..s..ss
ss..s..ss
ssssssssss
.sssssss
...sss

c
.....yyy
....yyyyy
....ykyyoo
....yyyyoo
y....yyy
yy.yyyyyy
yyyyyyyyyy
.yyyyyyyyy
..yyyyyyy
...oo.oo

e
....oo
...yyyy
..yyyyyy
..ywyyyy
..ywyyyy
..ywyyyy
.yyyyyyyy
yyyyyyyyyy
....oo
....oo

e
..rr..rr
.r..rr..r
..rrrrrr
gggggggggg
gggggggggg
.bbbrrbbb
.bbbrrbbb
.bbbrrbbb
.bbbrrbbb
.bbbrrbbb

c
...pppp
..pppppp
.ppppwwpp
.pppppppp
wwwwwwwwww
.oonoonoo
..onoono
...oooo
...onno
....oo

e
....gg
g...gg...g
gg..gg..gg
gg..gg..gg
gggggg..gg
ggggggggg
....gggg
....gg
..nnnnnn
...nnnn

k
..yyyyyy
y.yyyyyy.y
yyyyyyyyyy
y.yyyyyy.y
.yyyyyyyy
...yyyy
....yy
....yy
..nnnnnn
..nnnnnn

e
.nnnn
.nnnn
.neen
.nnnn
.nnnn
.nnnnn
.nnnnnnnn
.nnnnnnnnn
.kkkkkkkkk
.kk....kkk

c
..rryyrr
.rryyyyrr
rrryyyyrrr
rrryyyyrrr
rrryyyyrrr
.rryyyyrr
..ryyyyr
...n..n
...nnnn
...nnnn

e
....yy
...yyyy
..yyyyyy
.yywwwwyy
yywwkwwwyy
yywwkwwwyy
yywwkkkwyy
.yywwwwyy
..yyyyyy
...yyyy

e
nn
nn
nn
nn
nnnnnnnn
nrrrrrrn
nnnnnnnn
nn....nn
nn....nn
nn....nn

e
..g.gg.g
...gggg
....gg
...oooo
..oooooo
..onoooo
...oooo
...oono
....oo
....oo

c
.b.....b
bbb...bbb
..bb.bb
...bbb
.bbbbbbb
bbbbbbbbbb
bkbbbbbbbb
bbbbbbbbbb
.wwwwwww
..wwwww

g
.........n
..ddddd.nn
.ddgddgdnn
ddddddddd
dgddgddgd
ddddddddd
eeeeeeeee.
.ee...ee
.ee...ee

k
nn......nn
nnnnnnnnnn
nyyynnyyyn
nykynnykyn
nyyyooyyyn
nnnnoonnnn
nnennnnenn
nennennenn
.nnennnnn
..nn..nn

c
....b
...bbb
...bbb
..bbbbb
.bbbbbbb
.bwbbbbb
bbwbbbbbb
bbwwbbbbb
.bbbbbbb
..bbbbb

g
...kkkk
..kkkkkk
.rrrkkrrr
rrrrkkrrrr
rkkrkkrkkr
rkkrkkrkkr
rrrrkkrrrr
rrkrkkrkrr
.rrrkkrrr
..rrkkrr

c
....vv
.vvvvvvvv
..nnnnnn
..ekeeke
..eeeeee
.oooeeooo
eeooooooee
...dddd
...dddd
..rr..rr

k
...ssss
..ss..ss
..ss..ss
..ss..ss
.yyyyyyyy
.yyyyyyyy
.yyykkyyy
.yyykkyyy
.yyyyyyyy
.yyyyyyyy

e
...g.g
.ggggggg
..rrgrrr
.rrrrrrrr
rrwrrwrrrr
rrrrrrrrwr
.rwrrwrrr
..rrrrrr
...rwrr
....rr

c
....w
...www
..wwwww
..wwwww
...www
....n
.gg.n.gg
.gg.n.gg
..ggnggg
....ngg

s
bbbbbbbbbb
bkkkkkkkkb
bkgkkkkkkb
bkkgkkkkkb
bkgkgggkkb
bkkkkkkkkb
bbbbbbbbbb
....bb
....bb
..bbbbbb

e
..nnnnnn
.nnnnnnnn
nnekkkkenn
n.ekeeke.n
..eeeeee
..eennee
..erreee
...eeee
.gggggggg
gggggggggg

c
yy......yy
yyy....yyy
yyyyyyyyyy
.yykyykyy
.yyyyyyyy
.yyyooyyy
..yyyyyy
.yyyyyyyy
yynnyynnyy
.yyyyyyyy

c
...ggg
..ggggg
.gkgggkg
.ggggggg
ggggggggg
grrrrrrrg
gggggggggg
.ggyyygg
gg.yyy.gg
ggg...ggg

e
.nnn..nnn
nnnnnnnnnn
nneeeeeenn
.eekeekee
.eeeeeeee
.eeekkeee
.eekeekee
..eeeeee
...eeee

c
..........
.......nn
......nnnn
nn...nnnkn
.nnnnnnnnn
..nnnnnn
..nnnnnn
..nn..nn
..nn..nn
..kk..kk

c
wwww..wwww
wwwwwwwwww
www....www
..pppppp
.pkppppkp
.pppppppp
.pnppppnp
..pppppp
.wwwwwwww
wwwwwwwwww

g
....nn
...nnnn
..nn..nn
.nn....nn
nn......nn
nnnnnnnnnn
.eeeeeeee
.eeennee
.eeennee
.eeennee

e
...kkkk
...kkkk
...rrrr
.kkkkkkkk
..wwwwww
..wkwwkw
..wwoowww
..wwwwww
.wwwkwwww
wwwwkwwwww

c
.....g
..ggg.gg
..g.gg.gg
.g..nn..g
....nn
....nn
...nn
...nn
..eennee
eeeeeeeeee

k
.....w
....www
.wwwwwwwww
..wwwwwww
...wwwww
..wwwwwww
..www.www
.ww.....ww

g
..nnnn.e.e
.nnoonn.ee
.nonnon.ek
nnonnonnee
nnoonnonee
.nnnnnnnee
..nnnnneee
eeeeeeeee
.eeeeeee

b
......y
.yyy.yy
yyyyyyy
ykyyvyyyv
yyyyvyyyv
yyyyyvyy
yyyyyyy
.yyy.yy
......y

c
..ssssss
.sbbyybbs
.sbbyybbs
.syyyyyys
.syyyyyys
.sbbyybbs
.sbbyybbs
.ssbyybss
...syys
....ss

e
..kk
.kkkk..rr
kkkkkkkkkk
kkk....kkk
kk..cc..kk
kk.cccc.kk
kk..cc..kk
kkk....kkk
kkkkkkkkkk

e
...nn
..nnnn
...nn
...nn
...nn
..rrrr
.rryyrr
.rr..rr
.rryyrr
..rrrr

e
...gggg
..gg..gg
..gg..gk
..ggg..r
...gggg
.....ggg
gg....gg
ggg..ggg
.ggggggg
..ggggg

e
....r
...rrr
..rrrrr
.rrrrrrr
rrrrrrrrr
...nnn
.g.nnn.g
.ggnnngg
..gnnng
...nnn

c
.....rr
....rrrr
....rrrr
....rrrr
.....rr
.....s
....s
....s
.....s
....ss

s
...yyyy
..yyyyyy
..ykyyky
..yyyyyy
...yyyy
.bbbyybbb
bbbbbbbbbb
b.bbbbbb.b
y.bbbbbb.y
..bb..bb

g
.p.....p
ppp...ppp
pppppppppp
pkppppkppp
pppppppppp
.ppnnppppp
.pppppppp.
.pppppppp
.pp....pp
.nn....nn

c
......nn
.....nknn
.....nnnnn
.....nn
..n..nn
.nnnnnnn
nnnnnnnnn
nn.nn.nn
...n..n
..nn.nn

v
.....gg
....gg
.ooo.ooo
ooooooooo
ookooookoo
ookkookkoo
oooooooooo
okkkkkkkko
.ookkkkoo
..oooooo

e
..bbbbbb
.bccccccb
.bcwccccb
.bccccccb
.bccccccb
..bbbbbb
....nn
....nn
....nn
...nnnn

c
.........r
r.....rrrr
rrr.rrrwrr
.rrrrrwwwr
..rrrrrrrr
...rrrrrr
.ssssssss
.sssssss
..k...k

g
.rr
rrrr......
rkrrr
orrrrr
..rrrrrr
..wwrrrrrr
..wwwrrrrr
...wwwrr
....n.n
...nn.nn

k
...vvvv
.vvvvvvvv
vvyvvvvyvv
vvvvyyvvvv
vvyvvvvyvv
.vvvvvvvv
...wwww
...wwww
...wwww
..wwwwww

e
.ss
.sss
..ss..ss
...ssssss
...ssssss
..sssss
.ssss
ssss
sss
.s

c
...www
..wwwww.ww
.wwwwwwwww
wwwwwwwwww
wwwwwwwwww
.b..b..b
.b..b..b
b..b..b
b..b..b

g
..kk..kk
..k.kk.k
...yyyy
.wwkkkkww
wwwyyyywww
wwwkkkkwww
.wwyyyyww
...kkkk
....yy
....kk

e
oo......oo
ooo....ooo
oooooooooo
owoooooowo
okwoooowko
oowwoowwoo
.oowwwwoo
..owwwwo
...wkkw
....ww

c
....n
...nnn
..nngnn
.nnggnnn
.....n
...eee
..eeeee
.eekekee
.eeeeeee
..eeeee

e
bb......bb
.bb....bb
..bb..bb
...bbbb
....ss
...ssss
..ss..ss
.sss..sss
.s.s..s.s
.sss..sss

k
...cccc
..cccccc
.cckccckcc
.ccccccccc
.cccccccc
cc.cccc.cc
c.cc..cc.c
c.c..c..cc
..cc.cc
...c..c

g
...ssss
..ssssss
.ssssssss
.skkssssss
.ssssssss
eessssssee
.eeeeeeee
.ee.ee.ee

c
.y..yy..y
..yyyyyy
.yyyyyyyy
yyyoyyoyyy
.yyyyyyyy.
.yyoyyoyy
yyyyooyyyy
.yyyyyyyy
..yyyyyy
.y..yy..y

b
....y
....y
...yyy
...yyy
yyyyyyyyyy
.yykyykyy
..yyyyyy
..yyyyyy
.yyy..yyy
.yy....yy

c
s.ss..ss.s
ssss..ssss
.ss....ss
.ssssssss
.ssbssbss
.ssssssss
.ssssssss
.sssnnsss
.sssnnsss
ssssnnssss

k
....yy
...wwww
...yyyy
...wwww
...rrrr
...wwww
...rrrr
..wwwwww
..rrrrrr
nnnnnnnnnn

c
...kkkk
..kkkkkk
..kwkkwk
..kkookk
.kkwwwwkk
kkkwwwwkkk
k.kwwwwk.k
..kwwwwk
..kkwwkk
..oo..oo

c
.....sss
.ssssssss
ssssssssss
sssssskss
ssssssssss
.sssssss.s
.ss..ss..s
.ss..ss.ss
.ss..ss
.kk..kk

e
....nn
...bbbb
b.bbbbbb.b
bbbbbbbbbb
.bbwwbbb.b
..bwwbbbbb
..bbbbbbb
..bbbbbb
...bbbb
..nnnnnn

e
.....n
....ng
....yy
...yyyy
...yyyy
..ywyyyy
.ywyyyyyy
.ywyyyyyy
.yyyyyyyy
..yyyyyy

e
..bb..bb
.bbbccbbb
bbbbbbbbbb
bbbbyybbbb
b.byyyyb.b
..bbyybb
..bbbbbb
..bbbbbb
..bbbbbb
..bbbbbb

k
...yyyy
..yywyyy
.yywyyyyy
.yyyyyyyy
.yyyyyyyy
..yyoyyy
...yoyy
...ssss
...ssss
....ss

e
..rrrrrr
..rwwwwr
...nnnn
..oooooo
.oowwwwoo
.oowoowoo
.oowwwwoo
.oooooooo
..oooooo
...oooo

c
....kk
...eeee
..eeeeee
..yyooyy
..yyooyy
..yyooyy
..yyooyy
..yyooyy
..ssssss
..pppppp

e
....ss
....ss
.rrrrrrrr
yyyyyyyyyy
bbbbbbbbbb
.gggggggg
..rrrrrr
...yyyy
....bb
....kk

c
...rrrr
..rrrrrr
..rrwwrr
..rrwwrrrr
..rrrrrrrr
..rrrrrrrr
..rrrrrr
..rrrrrr
..wwwwww
..wwwwww

g
....rr
...rppr
..rrrrrr
..yyyyyy
.vvvvvvvv
.vyvvyvvy
gggggggggg
gyggyggygg
.rrrrrrrr
..nnnnnn
`);
