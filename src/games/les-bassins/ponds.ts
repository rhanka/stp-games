/** The ponds, made by make.ts: the basin of each cell, then how many layers of each hold water. From what asks the fewest deductions. */
export const PATH = {
  facile: (
    'aabbbaacbbaacccddeeedffgg:0220110 aabbbcddddccddeccffecggfe:1131000 abbbbaccddaceefagggfgggff:4011031 ' +
    'aabbcaaaacddecceeefceggff:2101300 aabccdbbccdbbeedbfffggggf:1301020 abbccabddcbbbddeeeffegggf:0212201 ' +
    'aaaabcaabbcdddbefgggeffgg:1300012 aaabbcccdbcccddeffddeeggd:0114000 aabbbacdddccccdeefggeefff:2101021 ' +
    'aaabbaacddaeccdfeeegfeegg:0120112 aabbcaaddcaeddfaeddfeeggg:2102011 aaabbaaabbcccbbdeeffdgggf:2202110 ' +
    'aaaabcdabbcdaeeddeeeffgge:3021300 aabccaabdeffbdefgggefggge:1301032 aaabcaddbcadeecaeeeeffggg:3202110 ' +
    'aabccaabddabbbbaeeefggeef:4300011 aabbbcaddeccffeccfeecgggg:2120120 aabccabbccaabbcddeeefffgg:2131011 ' +
    'aabccaabdeadddeffdggfffgg:0112201 aabccaabdcaaedeffeeegggge:2120111 aabbbcadbecfdbefffbeffggg:1301011 ' +
    'aabbcaaddceefdcgefgcggggc:1122100 abbbcaddcceedcceefffeggff:0122310 aaabbaaacdccccdeeeffeeegg:2010001 ' +
    'aaabbcddbbceffbcefggfffgg:0300230 abbbcadbbcedbcceffggeffgg:2111111 aaabcadebcfdebgffebgffebg:1111411 ' +
    'aaaaabacddbbccdeccfgeecfg:0230111 abccdabcddaeeffaggffaagff:1122022 aaabcabbbcadeecaddefgggff:1020211 ' +
    'aabbbaaabcddebcddeecfffgg:0212010 abccdabecdfbeddffegdffggg:0213211 abccbabbbbaddeefddggfddgg:1203001 ' +
    'abbbbaabccddbcceeefceggff:0320101 abbbcabbbcdeeccdeefgdeefg:0112102 aaabbcadeecaddecadffggdff:2113200'
  ).split(' '),
  moyen: (
    'aaabbbaacbbbcacdddcccedfcggeffgghhii:003021011 aaaabbcdaabbcdeffbcdeffgheeegghhheii:210001121 aaaabcdddabcdddabcdeeeffggehhfghhhii:333221101 ' +
    'aaabbbaccbddccccddcefffgheeffgheeeii:201212000 aaaabbaacccbdddeefdggeffhgggffhhggii:020212200 abccddabceddabbeefabbbgfhiiigfhiiigg:012211002 ' +
    'aaabbbcaadddccaddecfaeeeffggeehhggii:312220010 aabcccadbbccddbbccddbeefddgggfhhhiii:201410101 abbbccaabbccaaddcedddffeddfffegghhii:211022100 ' +
    'aabcddaabcefabbeefbbbgffhhhgffhhhiii:212103220 aabcccdabbccddbefghheefghheiiihhiiii:100220212 abbbccadddccaaddceaafghefffgheiifgge:313103101 ' +
    'aabcddbbbccdeffccdeffcggeffcggehhiii:113120211 abbcccadbeecfdbeggfddggghhhiiihhhiii:012310111 abbbccabbcccddccefdddeefgghhffggghii:111221111 ' +
    'aaabbcaaabbcdaeefcdddgffdddgffhhhiii:300200001 aaabbcaaaddceeeddceeeffghhiigghhhhgg:011210300 aaabbbaaaccbaddccbeffccgeeecgghhiigg:332110101 ' +
    'aabbccddebccdeeecfgeeecfghhhiiggggii:114030301 abbcddaacccdaaaccefgaheefgihheggiiie:213221201 abbbccabbddcabddecafddecfffdgghhiiig:433002201 ' +
    'aabbbcdabbbcdaabcceeffccghhficghhiii:221011211 aabbccdefggcdeffhhdeiiihdiiiihdddhhh:100112042 abbbccabbdccaeeddcafeedcafgggchhggii:223310010 ' +
    'aaaaabccaabbcddbbeffbbgehhiggehhiggg:110111210 aabbccaabbccdddddeffgddeffghiifgghhh:002212120 abbbbcaabbccddeffcddegggddehiidhhhii:111311001 ' +
    'aabbbcdaaabcddaeecfdaeegfdhhhgiihhgg:212401011 abbcddabbceeabbbeeafgeeeafghhiagghhi:111111222 aabbccddeeccddfeggdffehidffehidffhhh:011322100 ' +
    'aabbbcdebbfcdeebffddgghhddgghhdiighh:130302201 abbccdaaeccdaeefcdeeefffgghfffgghiii:210103020 abcddeabcceeaacfeeaaffeghffiighhffig:213103221 ' +
    'aaaabbacddeeccdffeccfffecggfhicghhhi:002033110 aabcdeaabcdefaagdeffgghhffggihffggii:310211012 abccddabcdddabeeddeeeefgehiifghhhhfg:202321020'
  ).split(' '),
  difficile: (
    'abbcccdaaeeffdgggefhdggghhhdiigghjjiikkkjjlllkkjj:201422120001 aaaaabbcdaeebbcddeebbfggehbbffiihjjfkkhhjjkkllhjj:000131140200 ' +
    'aabbbccaabbbbbaadeffgdddeeegddddeeehhhhiijkkhlllj:220120121110 aaabcccdeebbccddeefgchhhefgghhhefggiiiifgjkkillgj:012130501110 ' +
    'aabbbccaadbeccaaddeeefggheeefghhhiigghhjkillhhjkk:221232301121 aaabbccddebbccddebbbfgghhbffggiijffkkkljjjkkklljj:020220100212 ' +
    'aabccddaabccddeefccddeefffdgeefhiigjjhhhggjjkklll:222220010001 aabbccdaabbcddaabbcddeffggddehhgiidehhjiiikkkjjll:111201201010 ' +
    'aabbbccaaadbeeaafddeeggfheeeggfhiiejjfkilljjkkkll:311122012122 abbcccdaaaaaddeeeffddeegggdheijjghheiijjhkllljjjk:111231231001 ' +
    'abbbcccadddcccadddcceffdggheiffggheiijjhheikkjlle:311250123010 abccdddabbceedbbffggghffggiihjjjiiihhkkllihhkklll:011212012022 ' +
    'abbccccabbdcccabbdeeeffddeggffhieggffhiiggjjkklll:001333110110 aaabbccaaaddcceeffgchijjggghijjggkkijjlkkklllllkk:013110201210 ' +
    'aabbcccaddefccggdefhhgiijfhhiijjkhhiijlkkkiijlkkk:002021203332 abbbcccaadddccaaefghijjefghijjjggkkjjjgggkllllllk:202022011101 ' +
    'aaaaabbccdaabbccdeeeefffeeghiijkeghiijkkkkiijlllk:012211020021 aaabbcdaeffccdeeccccdeeeggghiijjgghkkjjllhkjjjlll:200201230121 ' +
    'abbccddabbeedfbbeeghfibggghfijjggkfiijggkfiillkkk:241015110020 aaabbbcaabbbccddddbccddddbcceefgghhijfkghlijkkgll:123011310110 ' +
    'aabcccdaabccddeebbfffeegghhieeggjjieklljjikklljjj:121040113201 aabbccdabbbdddeefffgghifffgghiiffgjkkiiggjlliiigj:020113200101 ' +
    'aabbbcdaabeecdafffeccggfffccggfhhicggjhhiijjjkkll:125220221100 aabbccdeffbdddeffbgdhiiijgghiijjgghiijjgkklljjkkk:021312113101 ' +
    'abbccddaeeccddeeefcffgggffffhhiijkkhhlljkkhhhjjjj:110102011310 aabbcccdddccccddeefffggeefhhgggiihhjjgiikljjjikkl:111101312102 ' +
    'aabcdddaabcdddabbcddefghheeefgghijjffkkiiifkkklll:331201221010 aabbbccaabddcceebbdffeeegghhiijggghiijkkgliijkkkl:011110220112 ' +
    'aaabbccaaabbdceaffbddeefffddgghiddjkghiidjkiiilll:121310211220 aabbcccddbbcccebbfgcceeffghheeffgiijkklliijkkllli:112011312110 ' +
    'abbcdeeaaccdeeaaccdddfaggdddfhhgiijkkhgijjkkklljj:102020221011 aaaaaaabbbacddebbbcddefgbhhhefggijjkkliijjllliiij:002122202201 ' +
    'abccccdabbceddbbbbeedbfggeedfffeeedhijjkkdhijjkll:040511122011 aabbcccaabbdccefbbdggefhhdiiffhddiiffjjiikfjjllkk:030023101110 ' +
    'aabbbbbaaccddeaaccddeffccgdeffhhggiffjjkliffjkkli:210122211012 abbbcddaebbcddfeebccdfeebgghffiighhjjiklhhjjkkllh:023102021102'
  ).split(' '),
};
export const DAYS = {
  facile: (
    'abcddabceeffffegffgegggge:0201401 abbbbaacddcccddccedfggeff:1021021 aabbbaabbcdeefcdeefcgggcc:1201101 ' +
    'aabbcabbbcdeeffdddggddggg:1212110 aaabbcaddbcadddeefggeefgg:2112020 aaabbcccddefffdeeefdeeggd:0001220 ' +
    'aabbbaabbcddeecfeeecfggec:1041101 abbbcabbdcaebdcaefffggfff:2312110 aaabbaaabbccdebfddeefddgg:1211120 ' +
    'abcddabcccaaacceafffeggff:1221100 abcddabcceafeeeffgeefgggg:2021031 aabbbccdbeffddeffgggffggg:1102101'
  ).split(' '),
  moyen: (
    'aabbbbccddbecccceefcgeeefggghhiigggh:112030301 aabbbbaaccdbeeefddeeefdgehiidghhhidd:120422021 abbbcdabbccdabeeccffeeecggeehciiiihh:200131020 ' +
    'abcccdabbccdbbbccdbeeffghhffggiigggg:013100111 aaaabbccddbeddddfegghhfegghhheiihhee:001232101 aaaabbcccdbbcccdeecffgeehhfggihffiii:003211102 ' +
    'aabcddaabcdeaabeeefagggefffhhhfffhii:312100021 aabcccdbbccedfbbeedffbggdffbgghhfiii:120213100 aabbccaabbcdaabbedafggeehfggeehiigee:122221111 ' +
    'aaabbbaaabccddeecfggeecfhhhiifhhhiif:120004110 aabcccabbddefbbddeffbgeehhgggehhiige:031211211 abcccdabbefdgbeefdgghhfigghhiigghhii:011303421'
  ).split(' '),
  difficile: (
    'abbcccdaeeffddgggfffhgggijjhiiiikjhliiikkkllllkkk:001200200111 aabbbccddebbffddeebffddeggffhggggiihhjjkklhhhhkkl:030233021012 ' +
    'aabbcccaabbbccaadbbeeadddbeeadddfgghhiifggjjkklll:410222011001 aaabbbcaaddccceeefgcceeefghheiiggjhiiggjjkilllkkk:012012103021 ' +
    'aaabbccaddeeefggghhffggiihffjjhhhhkjjjhkkkjlllkkk:111110140301 aabbcccdeebffcddggfhhddijjjjkiijjjlkiilljliiillll:012210104100 ' +
    'aabbccdaaaeecdfgghhcdfggihhdjjjihkklljiiiklljiiik:003410210102 aabcddeafbcdeeafbcgghifiggghiiigggjiikkjjjikkklll:122112211101 ' +
    'aaabbbcdaaaebcddfgeeeddfgghhdiiggjjkkkgjjjkkkgjll:122302300301 aaabbccddebbccdfebbggffhhgggifjjjggiffjkgliffkkll:030213301202 ' +
    'abbccddabbccddeeeefggheeefgghhijjgghhikllghkkkkll:210212120100 aabccdefabccdeffbccggffbchggifffhggiijkkglijjjjll:124213113002'
  ).split(' '),
};
