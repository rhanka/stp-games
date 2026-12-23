/** The villages, made by make.ts: a letter for the garden of each cell, in capitals where its cat lives. From what asks the fewest deductions. */
export const PATH = {
  facile: (
    'abbBbAbbbcddDbcdddcCeEdcc abbcDaBbccaacCcAaeecaaEcc abBbcAddccaddEcdDdccdddcC aaBbcAaaacaaaaCdDcccdddEc aabBbaAbbbaabbCaaDccEeddc ' +
    'aaaBbAcaaaccDeeccddEcCccc aabbBaaAabCabbbddbEedDbee aabBbcAaaaccadECcaddccDdd aaBccaaddCeAddceddDdEeedd abbbCabBbbAbdbbdddDdeEddd ' +
    'aaaBcaAaccdaaaCDccccdeEec AbcccbbcCcbBdddbbbdEddDde aaabBaaAbcDacccaacCceEccc aaaBbaAabcaaabCDeeeceeEec aaaBbcAabdcccbDCcceeccEee ' +
    'aaAaaaaabCaDbbcadbBcEebbb aaBbbAabbbabbCcdDbceddddE aAabbcaaBbCcccbcdDdbcdddE aaBccAdcccadcCedDcceddeeE AbbbcbbBccbbbcCdDbeeddeEe ' +
    'AaabbaaBbbacbdDaCceecccEe aaAaaBaaacbbadCdDddcdddEe AaaaaabBbbccccDcCcedcccEe aabBbaAaabaaacDeaCcdEeeed AbbbcbbBbcbbbcCdDdcedddEe ' +
    'AbbbbccBbdccbeDcCceecccEe abBbbabcbDAeccdeecCceEeee aAbbbcabBbCcddbddDbbddeeE aaabCaAabbaabBdEebddeeDdd AbbbbbbBcbddbcCdDdccddeEe ' +
    'aaBbbAabcbdddCcdDdceddddE abBccaabcCaAbddeaaDdEaadd aabbBaaAabCaaabcdeEedDdee aaAaabbaaCBbbdcbddDcbEedc aAaabaaaaBcaDbbCddebceeEe ' +
    'aaAaaaabcCaBbdcbbdDdEeddd'
  ).split(' '),
  moyen: (
    'aaabbBcAdddeccaaddEccddDdcccddddccCfFfdgccfffGgcc aaabcDdaaaBccdaAacccdaaaeCccaeeeccEFffeeceffGgeee aBbbaaaaaaaAaaaaaaacCDddccccddeFcccddefcGgddEeccc ' +
    'aaAaaabCaaaaabcaabBbbccabbbDeEafffdeffFffgeffffGg aabbccCaabbBccadDdeecAdadeecaaaeeEeaFaaaeeffgGeee aabBcccdAebeccdaeeEccDeeccccfffggGcffFggccgggggcC ' +
    'aAbbcccaadbBccaddbbcCaddDbbcEfddddcefFggdgefgggGg aabbbCcaaaBbbcAaaaaddaadaDddaEdddddfefdddGffFfffg abbBbccaAbddccaaaaDccaaacccCaeEfcccGeeffccgffffFc ' +
    'aaabBbbaaAbbccaaaacCcdddDcccdEdccccfedcccGFfdgggg aaaaaBbAaaaaaaaacDdddaCcddddccccddEccFffeeccffGge aabCccdAbbbbddeeeeBbdeEeeebdeffffbDeeFfffffffffGg ' +
    'aaaabCcaaBbbcdAeeeeedeefeegDfffEgggfFgggggffggGgg aabbCcdaaBbdddaabbbDdAaabeedaaaEeedaafeeeGaFfeggg aaaBbbbcAaabbbcaaadDdccCcdeeccccEefccccceFGgeeeee ' +
    'aaaabCcAddabbcddDbbbeffbbbbEfffBbbgfFffgggffffGgg aabbBccAddddccdddDcccdedccCfgEgffffgggfffFggGffff aabbbCcabbBbbbAaabbdbaaEbbddaaeeDddaafeddGaFfddgg ' +
    'aabbBccaabaccCaaAacddEaaaccdeaaddDdefgGdddfFffddd aaabbBbcaaAbbbCaabbbbcdaebbFddDeeefddddEeegGdeeee abBbbccaadebCcaadEccfaadddcFgAgddddggggDddGggggdd ' +
    'aaabBbbaaAacbbDaaaccbdaaCcccdaaceEcdFafeecfffffgG abbcCddabBbdddabedddDaAeedddfaaeeEdFgeeeeefggGeee aaaBbccaaaaccCAaaccccaadddEcaDddfeeadddFfeddGgfff ' +
    'aaaBbccddaacCcdAaacccdaaaccEdaFfcceDdgggggggggGgg aabbbBcaaAbbbcDdaeeccddeeEccfFegcccgggGcccgggcccC AbbbbbbaaaBbbbcCdbbbedcddeEeddDdeeeddddfgGddddFff ' +
    'aBbbccdaaabcdDaaaaCdeffAaadefffeeEefffGgefFffffff aaaaAaaaBaaaaabbbacaDbbEecddeeeecCceeeFfccGgggfcc abbbBbbaAaabbbaaaabcCaadDbccaaddeEcafFdeecGgdddec ' +
    'aaabbbBcCaabbbdcaAbbbDcaaaabddeeEbbddFgeebdffggGb aAbccccbbbccCcbbbBcccDbbbbbcdeffbbGeeefFbgeeEeggg abbccCdaabBbcdAaaddddaeddddDfEggdgdfefgGgdffFgggd ' +
    'aabbbBcaaDdeccadddEccAfcccccffggccCfffGgcgfFffggg abbBcccaAdbbccadddbcCaeddDccEeddfccegGfffcfffffFc aaaaabBaAcabbdeacCbddEfffbddffffDddffFddgdffffdGd'
  ).split(' '),
  difficile: (
    'aabbCcccaaBbbdddaaabeeDdfaaEeedgfAaahhhgffffhhgGfffffHhhFfffffhh aAbbbbbcadddbBbcdddeeffCddDeeffcdggeeeFfgghhEeefGhhhhhhfghhHhhhf ' +
    'aaAbbccdeaebbbCdeeeBddddEfddddddefddgDhdfFdggdhhggggGgghgggghhhH aaaAbbbbaabbbBbbcbbbbbbDcCbbbdddeccfFdddEcccfdgghcccgdGghhHggggg ' +
    'aaaaAaaabbaaaaCabbBaaaccDdbaaccceeeEffcceefffggGeeeffFfghHffffff aaaBbbbcaaabccCcaAaadddeaaaddddEaaDddeeeaddddFeeGddghfffggggHhhf ' +
    'AaabbbccabbbBcccaDdbbbbceeeEbbfceeefbffCeefffFffegGfffffgggffhHf aabbbCccdAbbbcecddbbfcEfddBbffffddddFfffDdddgfffddddgfhHddgGghhh ' +
    'aaabcdDdaaabCcccAaabbbccaaaBebbcabbbebbFabEeeggfabhheGgfaHhhggff aaaabBaacAaabaaacccaaaDaCcceaaddccceEdddccFgehhdccfgeehHccfGehhh ' +
    'aabBccccaaacccCcaaaaAaddaeeaeeeDFfeeeegghhEggggghhgggGgghHhggggg aaAbccccdbbbeeCcdddbBeecdDdfeeeegffFeeeeGffeeehhfffeeEehfffhhhhH ' +
    'AbbbccccaadbBcccadDbccccdddbbcCceeeEbbccfFfeecccfffgeGggfffggghH aabBbcccaAaabcccadaabceEddfccCcgDffhhcggffffHgggffFfggggffggggGg ' +
    'aBbcccccabcCccccAaaccccdaacccdDdaaaeEdddaaFegdddaafegGhdaaaegghH aabbBccdaabecccDaAbeccccfaaeeeCcFggeccccggGechhcgeeeeHhcgeeEeehh ' +
    'aaaaabbCaaaaBbdcaaAeddddfageeDddFageeeedgggEeeddgGgeeeddgggeeeHh aAbbbbbbabbbbbcBaaaddCcbaaaDdccbaaacccEbFafgcceefffgHheeffGgeeee ' +
    'AbbcccccabbBdccefbbddCeeffddddgEhfFfddgghdddDggghdddggGghHddgggg aAbbbcccbbbbBcccbbbbccCcddeEccccDddeffccdgGfffchggffffhHggfffFff ' +
    'aaaaaaBbaAaaaaabaaaCbbbbDdcccbefggGgeeefghhhhEefgghhhehFgghhHhhh aaaaBbbbaacbbbDdaaCcbbbdAaaccceeaaaceEeeaafeeeeGaafHeeggfFfheggg ' +
    'aaBbccddaaacccDdeaaCccfdeAaaccffeeeaFfffeeeffghHeeeeeGggEeeeeegg abbcccdDaabBcccdaabbccCdaaAbbccdEaaccccdeaaafFcdeGaahfcfeghhHfff ' +
    'aaAbccccaadbbBcceedDcccceeecccCfgEhchcffgghhHcffGhhhffffhhhhfffF aaabbCcdaaaBbbbdaeeffbbDaAefffddeeeeFfdgEeegggggeeGgggggeeggggHh ' +
    'aaBbbbbbaabccDddAeecccffeeeccfFfeeecCcffeeecccfGeehHecfgeEeeeccc aaBccdddAabcddddaecCccddeefffcDgeeeeFfhgeeeeefhGeEehhhhhhhhhhHhh ' +
    'abbBbccdaaadbbCdeAedddddeeeeeDfdEeeegfffeeGggfffeeggFfffeeeffhhH aaabBccdaaaeecCdaAaeecddaffEeccdaffffFcdagfffddDggHhffddGfffffdd ' +
    'aBccddddabcccEedaaaCcdedaaaacddDAaafcddfaaFffffffaafghHgffffGggg aAbbbbccdddbBbccdddbcccCddDcccccdddcceEcFdddceeeffgdcHeegggGchee ' +
    'aaaabccCaaaaBbcdEeeabbbdffAaaaddffaaaDddfFffddddfffffdGdfffHhggd AaaabbbbacbbbBbbaCccbbbbcccDbbbbccddeeeFcceeEggfcheeegGfchHgggff ' +
    'aabccccCaabbBbccaaAbbdccaaabbDcceEadddfceeaddgFcHggddggghggGgggg AabcccccbbBbccdcbbbccEddbbbCceddbbbceedDbbbfGegdfFffgggdfffffhHd'
  ).split(' '),
};
/** Those of the days, which can be turned eight ways. */
export const DAYS = {
  facile: (
    'aaBbcAabbcabbCcdDddeddddE abBcdAcccdaecCdaEcddaaddD aaBbbAbbbbacbDdaCceeccccE aaaBcaAcccdaacCDcccceeEee aabBbcAbbdccccDeeCccEeeec ' +
    'aaaAbaCcbbacddBEdddbddDdb aaaBbaAabcaaacCddEedDdddd aaAabCabbbaaadBeEaddeedDd aBbbcaacCcAdddeaaadEadDde abBbcAbdccbbdCcdDdccddccE ' +
    'aAaabcccaBccDdbCcdddcceEe abbbBaCcbbadcEbAddeeaaDde'
  ).split(' '),
  moyen: (
    'aaaAaaaaaaaaaBaCaddbbdcdddEeDdddffeddGggffggggFff aaabbbCabBbbdcaaaaDdceAaffffeeaFfffEeeeffgeeeffGg abBcccdaaccccDaccCeeeAcceeeeffffeEefFgfeeeffggGee ' +
    'aaAaaaabaaacCcBaaccccbbaaDecbbfddeEbbfGgeefFffeee aaAaaaaaaaaaaBacdEebbfCdddbbffdfDddFfdfdddfffffGg aBcccddabeecDdAaecccdeeEcccceffcCcgeeffcgGeffFggg ' +
    'aabbBccaaDdbccAaaccccaaacccCeEecffcgggggFcgggGggc aabcCddaaBcddeaabddDefAbgeeeffbGeeeffffeeEFffffff aBbbcccabdcccEabdFcceaadfcCcaaDdcccaaggGggAaaaagg ' +
    'aAbbbbbcddbBddCddddddddeDdfdedeeeFgeeEeefgeeeeegG aaaaabCdaaaBbcdaAaabbDeeafffeegggFfeegGggfeEeeggg aabBaaaaAaaacaddeecCcDddecccdeEeeccdeeeFfcdeeeegG'
  ).split(' '),
  difficile: (
    'aBbcccccabbdcccCAaedccccaaeddDccaaeEffccaeeeffFcaeGhffffggghHfff abBcccccAddccccceedDddcceEedddcceedddCcfeeedggfFeggdGghhegggghHh ' +
    'AabbbbbbccddbBbbccCdbbbbcdddDbbbeedddffFgEggddhfgggdddHfgggGgghf aabBccccaAaaccccaaacccCcDaaaccccdddeEeffdeeeeefFdddeeGffddHhegff ' +
    'aaabBbbbaaCcbbbbaaaccdEbAfaccdegafadddeGafffdHhgfFffddddfffDdddd aaaabbCcaaaBbcccAaaaadeeaaaafddEaGafffddggfffDddggFffhddggfhHhdd ' +
    'aaaaBbccaaaddbCcaAaadddcaaaDdddeaaaddddEffGgddeeFffgdddeffggdHhe aaAaabbbcccdaaeBcCcdddeecdcDddeecddddEeeFddeeeeeffffeeGgffffHhgg ' +
    'aaaaBbbcdaAeebccDdddeeecdddeeeCcdddEeeccddeeeefGddhhhFfghHhhhffg aAbbcccdabbbbccDeeebBccfeeEebccfggeeeCcfGeeecccfgggeccFfgghHccff ' +
    'aaaaaBbbaaaAaabbaaaaaaCbDeecaacbdecccccFeEeeffffeeeeGgffeeHhffff aaaAbbbcddabbbbCddbbbBbbddDbbbeeFfddbbbefddgeeEefffgGeeehHfggggg'
  ).split(' '),
};
