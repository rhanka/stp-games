/** The codes, made by make.ts: how many kinds, the code, then the tries on the sand. From what asks the fewest deductions. */
const unpack = (kinds: number, list: string): string[] => {
  const size = kinds - 2;
  return list.split(' ').map((raw) => {
    let out = `${kinds}:${raw.slice(0, size)}:`;
    for (let i = size; i < raw.length; i += size) out += (i > size ? ',' : '') + raw.slice(i, i + size);
    return out;
  });
};
export const PATH = {
  facile: unpack(5,
    'ebaecabea edbedcdeb bdcbeccdb cbacabdba cdbaebcae adbacebad cbdcbebde cdbbdeaeb debdacdce ' +
    'debceddca daedabbae cdadcaedb adeaecbcecbd ceaeacdea cbdcaddae ceddebabeeda dcbecbaeb dbeeaccadcbe ' +
    'dcebaebda bdacedbca bceabddae baeebcaeb cbaecadbe dacdecebc bceeacdeabec edabdecba edcbdaabe ' +
    'dbacebbad dbccdbbda decabeecadbe edadbabdcabe cbeadcacbeda cbdaecbaeacb cabbceebdbdc ecaadeecbbac ' +
    'beddeacdbdcb',
  ),
  moyen: unpack(6,
    'bdefcbeabdcedefa efbdfecdfcadeafc bdafedbcbeadebda eadbebdcdaefdcae becaeafcfdcefeba fcdefadefedb ' +
    'dcbafebcfdbafeca cefdacfdebcdbcad ecfddbfeabecefbaebac dcbfdabfecfd cfeabfacfcdebfec efdaedbfaecdfbdadfbc ' +
    'fdabcedadcafadef bacfcfdafaecbdca cfadfacbcaebebfdadbe adfbadefbdacbeca edbccfedbdcaebac abdcfbaeabdeacde ' +
    'bdeacfdacbfadeba fceafacbbecafedcfabd facbabedfaeccafe dcaeeadcdaefdebf abdfdefcaecbcfbaebfd ecfbdbfcecfacbaf ' +
    'bedcadcbfdbaafbcbefd aebcbadfacfbcefb cebffaecacebfebd dbcafdaebeacafdbecfa afedcbafdecadbfabace ' +
    'febddecaeadfbacdcfea ecdbbceffabeaebfdfec dceaedbaecbdcbafcbde abdfcaefebfcdacfedfa dbecdebfdfbcdefa ' +
    'befdfaebcfabfcaddeba dacbdafccdfecade',
  ),
  difficile: unpack(6,
    'ecbffcdedbefafbc becfcebdacefdfcb fbdaebafbacdfeab cefbcbafbdceabfc acfbfadbaebfecda bdcacdebaecbbadf ' +
    'bceadbecbadcecaf bcdfbdacbacdadcf aedbdecaacbedcab cdbeeabdbcaecead fbacadcfdeabbfdc cdebeacbadfedbac ' +
    'bcefecbdcbaebfca bdafacbfbcdedfca debacabecdfabaef dfebfbadeacbdefa abecfdeadecbbadc cebdcdafefbcaedbfbed ' +
    'fbacbfcefabefcae cbefacfeaebfabcf ecdabedcefaddecf bdaebcdaabdfedfb dafceacfbcafabfd fcabcfdbedafbdae ' +
    'afcdcbedfacbebad dfabbcdabeadfacb acbfebcfafedaedc fdabadcffbedcbae baecaefbeafccafb caedecdfdafcaedffeda ' +
    'dcebfdecafbdfecbdefc facbbdcfbaedfeac fcbeaebcecfabafc acbeaefdfcebadfc dacefcadafdeaefc efcafebcbeacebfa',
  ),
};
/** Those of the days: each shell can take the name of another one. */
export const DAYS = {
  facile: unpack(5,
    'acbdebecd abddabcbe edccedcdb aecadceda edbedaaeb aecbcacae baedecbad badbaedec bcaacedbcced ' +
    'bedecbceacde cbebacaeccbd bcdedcedaacd',
  ),
  moyen: unpack(6,
    'badfbfcabafd afdeafbdacde dcbfdbaefcadfceaadcf edcfdebfcbeffcbeadec fbcefdbabfdcbafe bfcddacfabfdbace ' +
    'ceafadebbecddbaefdba acbdafdbaefbecdbdbae afdcbdeccfadecba fadefcbafebdfbacefba bcfdbedcfcbedebcecdf ' +
    'deafecdbbdacadcfbcae',
  ),
  difficile: unpack(6,
    'ebcdaebddbfeafcb efcbebacbfadcdeb ecfaafebdcbfeabc ebfdecdbfaeddfce befcebacdafbafce ebfcbcdedbaffdec ' +
    'defacedaceafcfed ecdffbceebfdebdc ecbafcaecbfebaef edbcadebdcaecbea ebdfefabbeaddbce fedafdbcfcebbead',
  ),
};
