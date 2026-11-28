// 解説用の図(軽い線画 SVG)。データ側から "figs" / "fig" で ID を指定して使う
'use strict';
window.TK_FIGS = {
  'fig-setback': {
    caption: 'セットバック: 幅4m未満の2項道路では、道の中心線から2m下がった線が道路の境界線とみなされる。色の部分には建物も塀も建てられない。',
    svg: `<svg viewBox="0 0 340 240" role="img" aria-label="2項道路のセットバックの図">
  <rect class="f-land" x="10" y="14" width="320" height="71"/>
  <rect class="f-land" x="10" y="145" width="320" height="71"/>
  <rect class="f-road" x="10" y="85" width="320" height="60"/>
  <rect class="f-set" x="10" y="75" width="250" height="10"/>
  <rect class="f-set" x="10" y="145" width="250" height="10"/>
  <rect class="f-house" x="40" y="26" width="90" height="40" rx="3"/>
  <rect class="f-house" x="150" y="166" width="90" height="40" rx="3"/>
  <text class="f-txt" x="85" y="50" text-anchor="middle">建物</text>
  <text class="f-txt" x="195" y="190" text-anchor="middle">建物</text>
  <text class="f-txt" x="210" y="40">土地A</text>
  <text class="f-txt" x="50" y="200">土地B</text>
  <line class="f-center" x1="10" y1="115" x2="260" y2="115"/>
  <text class="f-sub" x="20" y="110">道の中心線</text>
  <text class="f-sub" x="150" y="134" text-anchor="middle">いまの道(幅3m)</text>
  <line class="f-dim" x1="285" y1="115" x2="285" y2="77" marker-end="url(#tkah)" marker-start="url(#tkah)"/>
  <line class="f-dim" x1="285" y1="115" x2="285" y2="153" marker-end="url(#tkah)"/>
  <line class="f-tick" x1="262" y1="115" x2="300" y2="115"/>
  <text class="f-txt" x="292" y="99">2m</text>
  <text class="f-txt" x="292" y="138">2m</text>
  <text class="f-sub" x="10" y="232">色の帯 = 下がる部分(道路とみなされる)</text>
  <defs><marker id="tkah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M1 1L8 5L1 9" fill="none" stroke="context-stroke" stroke-width="1.5"/></marker></defs>
</svg>`,
  },
  'fig-ppp': {
    caption: 'PPP(官民連携)は大きな傘。その中に、PFI・指定管理者・Park-PFI などの手法がある。Park-PFI は名前に PFI がつくが、PFI法ではなく都市公園法の制度。',
    svg: `<svg viewBox="0 0 340 230" role="img" aria-label="PPPの中にある手法の図">
  <rect class="f-c1" x="6" y="6" width="328" height="218" rx="14"/>
  <text class="f-head" x="20" y="28">PPP(官民連携)</text>
  <rect class="f-c2" x="20" y="42" width="170" height="104" rx="10"/>
  <text class="f-txt" x="32" y="62">PFI(PFI法)</text>
  <text class="f-sub" x="32" y="84">BTO・BOT・BOO・RO</text>
  <rect class="f-box" x="32" y="96" width="146" height="38" rx="8"/>
  <text class="f-sub" x="105" y="120" text-anchor="middle">コンセッション</text>
  <rect class="f-box" x="202" y="42" width="118" height="48" rx="10"/>
  <text class="f-txt" x="261" y="62" text-anchor="middle">指定管理者</text>
  <text class="f-sub" x="261" y="80" text-anchor="middle">地方自治法</text>
  <rect class="f-box" x="202" y="98" width="118" height="48" rx="10"/>
  <text class="f-txt" x="261" y="118" text-anchor="middle">Park-PFI</text>
  <text class="f-sub" x="261" y="136" text-anchor="middle">都市公園法</text>
  <rect class="f-box" x="20" y="158" width="300" height="52" rx="10"/>
  <text class="f-sub" x="170" y="180" text-anchor="middle">そのほか: 包括的な民間委託、</text>
  <text class="f-sub" x="170" y="198" text-anchor="middle">公有地の貸し付け、ネーミングライツ など</text>
</svg>`,
  },
  'fig-parkpfi': {
    caption: 'Park-PFI: 事業者はカフェなどの売上から使用料を払い、園路や広場の整備もして市に引き渡す(整備費の一部を市が払うこともある)。市は期間をのばすなどの特例で後押しする。',
    svg: `<svg viewBox="0 0 340 250" role="img" aria-label="Park-PFIのしくみの図">
  <defs><marker id="tkah2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M1 1L8 5L1 9" fill="none" stroke="context-stroke" stroke-width="1.5"/></marker></defs>
  <text class="f-sub" x="170" y="22" text-anchor="middle">公募で選ぶ・認定で最長20年などの特例</text>
  <rect class="f-box" x="20" y="34" width="120" height="44" rx="8"/>
  <text class="f-txt" x="80" y="61" text-anchor="middle">民間事業者</text>
  <rect class="f-box" x="200" y="34" width="120" height="44" rx="8"/>
  <text class="f-txt" x="260" y="61" text-anchor="middle">市(公園管理者)</text>
  <line class="f-dim" x1="198" y1="56" x2="144" y2="56" marker-end="url(#tkah2)"/>
  <rect class="f-land" x="8" y="118" width="324" height="124" rx="12"/>
  <text class="f-sub" x="20" y="236">公園</text>
  <rect class="f-set" x="24" y="140" width="128" height="72" rx="8"/>
  <text class="f-txt" x="88" y="170" text-anchor="middle">カフェ・売店</text>
  <text class="f-sub" x="88" y="190" text-anchor="middle">(収益施設)</text>
  <rect class="f-road" x="188" y="140" width="128" height="72" rx="8"/>
  <text class="f-txt" x="252" y="170" text-anchor="middle">園路・広場など</text>
  <text class="f-sub" x="252" y="190" text-anchor="middle">(特定公園施設)</text>
  <line class="f-dim" x1="80" y1="80" x2="80" y2="136" marker-end="url(#tkah2)"/>
  <text class="f-sub" x="86" y="112">建てて運営</text>
  <line class="f-dim" x1="132" y1="80" x2="222" y2="136" marker-end="url(#tkah2)"/>
  <text class="f-sub" x="170" y="100">売上で整備</text>
  <line class="f-dim" x1="290" y1="138" x2="290" y2="82" marker-end="url(#tkah2)"/>
  <text class="f-sub" x="284" y="114" text-anchor="end">引き渡す</text>
</svg>`,
  },
  'fig-touki': {
    caption: '登記事項証明書のつくり。表題部は土地そのもの、権利部の甲区は所有権、乙区は抵当権など所有権以外の権利。',
    svg: `<svg viewBox="0 0 340 250" role="img" aria-label="登記事項証明書のつくりの図">
  <rect class="f-box" x="10" y="8" width="320" height="234" rx="10"/>
  <text class="f-head" x="170" y="30" text-anchor="middle">登記事項証明書(土地)</text>
  <rect class="f-c1" x="22" y="42" width="296" height="58" rx="8"/>
  <text class="f-txt" x="34" y="64">表題部</text>
  <text class="f-sub" x="34" y="86">所在・地番・地目・地積(面積)</text>
  <text class="f-sub" x="306" y="64" text-anchor="end">土地のプロフィール</text>
  <rect class="f-c2" x="22" y="110" width="296" height="58" rx="8"/>
  <text class="f-txt" x="34" y="132">権利部(甲区)</text>
  <text class="f-sub" x="34" y="154">所有権: だれが・いつ・なぜ持ち主に</text>
  <text class="f-sub" x="306" y="132" text-anchor="end">持ち主の移り変わり</text>
  <rect class="f-set" x="22" y="178" width="296" height="54" rx="8"/>
  <text class="f-txt" x="34" y="200">権利部(乙区)</text>
  <text class="f-sub" x="34" y="221" style="fill:#1d2a30">抵当権・地上権など所有権以外</text>
  <text class="f-sub" x="306" y="200" text-anchor="end" style="fill:#1d2a30">つきもの</text>
</svg>`,
  },
  'fig-hikkai': {
    caption: '筆界は登記の公式の線で、合意では動かない。所有権界は持ち物の線で、一部を売ったりすると筆界とずれることがある。',
    svg: `<svg viewBox="0 0 340 230" role="img" aria-label="筆界と所有権界のちがいの図">
  <rect class="f-land" x="20" y="30" width="300" height="150"/>
  <text class="f-txt" x="80" y="60" text-anchor="middle">Aさんの土地</text>
  <text class="f-sub" x="80" y="78" text-anchor="middle">(1番)</text>
  <text class="f-txt" x="260" y="60" text-anchor="middle">Bさんの土地</text>
  <text class="f-sub" x="260" y="78" text-anchor="middle">(2番)</text>
  <rect class="f-set" x="150" y="30" width="40" height="150" opacity=".55"/>
  <line class="f-center" x1="190" y1="22" x2="190" y2="188"/>
  <line x1="150" y1="22" x2="150" y2="188" stroke="#1f7a8c" stroke-width="3"/>
  <text class="f-sub" x="150" y="16" text-anchor="middle" style="fill:#1f7a8c;font-weight:700">筆界</text>
  <text class="f-sub" x="196" y="16" style="fill:#b3412e;font-weight:700">所有権界</text>
  <text class="f-sub" x="170" y="120" text-anchor="middle">Bが</text>
  <text class="f-sub" x="170" y="136" text-anchor="middle">Aに</text>
  <text class="f-sub" x="170" y="152" text-anchor="middle">売った</text>
  <text class="f-sub" x="20" y="204">青い線(筆界): 登記の線。合意では動かない</text>
  <text class="f-sub" x="20" y="222">赤い点線(所有権界): 一部を売って分筆しないとずれる</text>
</svg>`,
  },
  'fig-kakaku': {
    caption: '公示価格を100としたときの目安。相続税路線価は8割くらい、固定資産税評価額(土地)は7割くらい。実際の取引の値段(実勢価格)は、場所や時期でこれより高くも低くもなる。',
    svg: `<svg viewBox="0 0 340 220" role="img" aria-label="公示価格・相続税路線価・固定資産税評価額の水準のくらべ">
  <line x1="40" y1="180" x2="330" y2="180" stroke="#9aa9ae" stroke-width="1.5"/>
  <rect class="f-c1" x="58" y="40" width="64" height="140" rx="6"/>
  <rect class="f-c2" x="148" y="68" width="64" height="112" rx="6"/>
  <rect class="f-set" x="238" y="82" width="64" height="98" rx="6"/>
  <text class="f-head" x="90" y="32" text-anchor="middle">100</text>
  <text class="f-head" x="180" y="60" text-anchor="middle">約80</text>
  <text class="f-head" x="270" y="74" text-anchor="middle">約70</text>
  <text class="f-txt" x="90" y="198" text-anchor="middle">公示価格</text>
  <text class="f-txt" x="180" y="198" text-anchor="middle">相続税路線価</text>
  <text class="f-txt" x="270" y="198" text-anchor="middle">固定資産税</text>
  <text class="f-sub" x="90" y="214" text-anchor="middle">国</text>
  <text class="f-sub" x="180" y="214" text-anchor="middle">国税庁</text>
  <text class="f-sub" x="270" y="214" text-anchor="middle">市町村(評価額)</text>
</svg>`,
  },
  'fig-venn': {
    caption: '2つの「道路」は目的がちがうので、重なるところと、片方だけのところがある。',
    svg: `<svg viewBox="0 0 340 250" role="img" aria-label="道路法の道路と建築基準法の道路の重なりの図">
  <circle class="f-c1" cx="125" cy="135" r="100"/>
  <circle class="f-c2" cx="215" cy="135" r="100"/>
  <text class="f-head" x="80" y="22" text-anchor="middle">道路法の道路</text>
  <text class="f-head" x="262" y="22" text-anchor="middle">建築基準法の道路</text>
  <text class="f-sub" x="75" y="115" text-anchor="middle">幅4m未満で</text>
  <text class="f-sub" x="75" y="132" text-anchor="middle">2項道路の</text>
  <text class="f-sub" x="75" y="149" text-anchor="middle">指定がない</text>
  <text class="f-sub" x="75" y="166" text-anchor="middle">市町村道</text>
  <text class="f-txt" x="170" y="96" text-anchor="middle">幅4m以上の</text>
  <text class="f-txt" x="170" y="114" text-anchor="middle">国道</text>
  <text class="f-txt" x="170" y="132" text-anchor="middle">都道府県道</text>
  <text class="f-txt" x="170" y="150" text-anchor="middle">市町村道</text>
  <text class="f-sub" x="170" y="170" text-anchor="middle">(2項指定の</text>
  <text class="f-sub" x="170" y="186" text-anchor="middle">市町村道も)</text>
  <text class="f-sub" x="268" y="106" text-anchor="middle">位置指定道路</text>
  <text class="f-sub" x="268" y="123" text-anchor="middle">開発道路</text>
  <text class="f-sub" x="268" y="140" text-anchor="middle">(市町村道になる前)</text>
  <text class="f-sub" x="268" y="157" text-anchor="middle">2項道路の</text>
  <text class="f-sub" x="268" y="174" text-anchor="middle">私道</text>
</svg>`,
  },
};
