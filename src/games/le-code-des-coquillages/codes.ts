/** The codes, made by make.ts: how many kinds, the code, then the tries on the sand. From what asks the fewest deductions. */
export const PATH = {
  facile: (
    '5:eba:eca,bea 5:edb:edc,deb 5:bdc:bec,cdb 5:cba:cab,dba 5:cdb:aeb,cae 5:adb:ace,bad 5:cbd:cbe,bde 5:cdb:bde,aeb 5:deb:dac,dce ' +
    '5:deb:ced,dca 5:dae:dab,bae 5:cda:dca,edb 5:ade:aec,bce,cbd 5:cea:eac,dea 5:cbd:cad,dae 5:ced:deb,abe,eda 5:dcb:ecb,aeb 5:dbe:eac,cad,cbe ' +
    '5:dce:bae,bda 5:bda:ced,bca 5:bce:abd,dae 5:bae:ebc,aeb 5:cba:eca,dbe 5:dac:dec,ebc 5:bce:eac,dea,bec 5:eda:bde,cba 5:edc:bda,abe ' +
    '5:dba:ceb,bad 5:dbc:cdb,bda 5:dec:abe,eca,dbe 5:eda:dba,bdc,abe 5:cbe:adc,acb,eda 5:cbd:aec,bae,acb 5:cab:bce,ebd,bdc 5:eca:ade,ecb,bac ' +
    '5:bed:dea,cdb,dcb'
  ).split(' '),
  moyen: (
    '6:bdef:cbea,bdce,defa 6:efbd:fecd,fcad,eafc 6:bdaf:edbc,bead,ebda 6:eadb:ebdc,daef,dcae 6:beca:eafc,fdce,feba 6:fcde:fade,fedb ' +
    '6:dcba:febc,fdba,feca 6:cefd:acfd,ebcd,bcad 6:ecfd:dbfe,abec,efba,ebac 6:dcbf:dabf,ecfd 6:cfea:bfac,fcde,bfec 6:efda:edbf,aecd,fbda,dfbc ' +
    '6:fdab:ceda,dcaf,adef 6:bacf:cfda,faec,bdca 6:cfad:facb,caeb,ebfd,adbe 6:adfb:adef,bdac,beca 6:edbc:cfed,bdca,ebac 6:abdc:fbae,abde,acde ' +
    '6:bdea:cfda,cbfa,deba 6:fcea:facb,beca,fedc,fabd 6:facb:abed,faec,cafe 6:dcae:eadc,daef,debf 6:abdf:defc,aecb,cfba,ebfd 6:ecfb:dbfc,ecfa,cbaf ' +
    '6:bedc:adcb,fdba,afbc,befd 6:aebc:badf,acfb,cefb 6:cebf:faec,aceb,febd 6:dbca:fdae,beac,afdb,ecfa 6:afed:cbaf,deca,dbfa,bace ' +
    '6:febd:deca,eadf,bacd,cfea 6:ecdb:bcef,fabe,aebf,dfec 6:dcea:edba,ecbd,cbaf,cbde 6:abdf:caef,ebfc,dacf,edfa 6:dbec:debf,dfbc,defa ' +
    '6:befd:faeb,cfab,fcad,deba 6:dacb:dafc,cdfe,cade'
  ).split(' '),
  difficile: (
    '6:ecbf:fcde,dbef,afbc 6:becf:cebd,acef,dfcb 6:fbda:ebaf,bacd,feab 6:cefb:cbaf,bdce,abfc 6:acfb:fadb,aebf,ecda 6:bdca:cdeb,aecb,badf ' +
    '6:bcea:dbec,badc,ecaf 6:bcdf:bdac,bacd,adcf 6:aedb:deca,acbe,dcab 6:cdbe:eabd,bcae,cead 6:fbac:adcf,deab,bfdc 6:cdeb:eacb,adfe,dbac ' +
    '6:bcef:ecbd,cbae,bfca 6:bdaf:acbf,bcde,dfca 6:deba:cabe,cdfa,baef 6:dfeb:fbad,eacb,defa 6:abec:fdea,decb,badc 6:cebd:cdaf,efbc,aedb,fbed ' +
    '6:fbac:bfce,fabe,fcae 6:cbef:acfe,aebf,abcf 6:ecda:bedc,efad,decf 6:bdae:bcda,abdf,edfb 6:dafc:eacf,bcaf,abfd 6:fcab:cfdb,edaf,bdae ' +
    '6:afcd:cbed,facb,ebad 6:dfab:bcda,bead,facb 6:acbf:ebcf,afed,aedc 6:fdab:adcf,fbed,cbae 6:baec:aefb,eafc,cafb 6:caed:ecdf,dafc,aedf,feda ' +
    '6:dceb:fdec,afbd,fecb,defc 6:facb:bdcf,baed,feac 6:fcbe:aebc,ecfa,bafc 6:acbe:aefd,fceb,adfc 6:dace:fcad,afde,aefc 6:efca:febc,beac,ebfa'
  ).split(' '),
};
/** Those of the days: each shell can take the name of another one. */
export const DAYS = {
  facile: (
    '5:acb:deb,ecd 5:abd:dab,cbe 5:edc:ced,cdb 5:aec:adc,eda 5:edb:eda,aeb 5:aec:bca,cae 5:bae:dec,bad 5:bad:bae,dec 5:bca:ace,dbc,ced ' +
    '5:bed:ecb,cea,cde 5:cbe:bac,aec,cbd 5:bcd:edc,eda,acd'
  ).split(' '),
  moyen: (
    '6:badf:bfca,bafd 6:afde:afbd,acde 6:dcbf:dbae,fcad,fcea,adcf 6:edcf:debf,cbef,fcbe,adec 6:fbce:fdba,bfdc,bafe 6:bfcd:dacf,abfd,bace ' +
    '6:ceaf:adeb,becd,dbae,fdba 6:acbd:afdb,aefb,ecdb,dbae 6:afdc:bdec,cfad,ecba 6:fade:fcba,febd,fbac,efba 6:bcfd:bedc,fcbe,debc,ecdf ' +
    '6:deaf:ecdb,bdac,adcf,bcae'
  ).split(' '),
  difficile: (
    '6:ebcd:aebd,dbfe,afcb 6:efcb:ebac,bfad,cdeb 6:ecfa:afeb,dcbf,eabc 6:ebfd:ecdb,faed,dfce 6:befc:ebac,dafb,afce 6:ebfc:bcde,dbaf,fdec ' +
    '6:defa:ceda,ceaf,cfed 6:ecdf:fbce,ebfd,ebdc 6:ecba:fcae,cbfe,baef 6:edbc:adeb,dcae,cbea 6:ebdf:efab,bead,dbce 6:feda:fdbc,fceb,bead'
  ).split(' '),
};
