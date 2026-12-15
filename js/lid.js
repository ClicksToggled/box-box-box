// The racing helmet, drawn once and recoloured through CSS variables:
// --a main, --d dark, --w light shell, --p fine line, --v and --u visor tint.
const SHELL = 'M184 664C128 600 90 500 92 392C93 290 128 205 190 162C276 103 390 80 500 83C612 87 692 132 748 198C791 250 816 300 830 350L846 366C872 428 889 490 891 552L907 604C914 644 902 704 864 788C700 742 520 706 360 682C300 673 240 667 184 664Z';
const WINDOW = 'M238 160C235 140 250 134 304 138C430 147 566 170 664 210C742 243 792 292 814 338C640 318 420 268 272 230C248 223 242 190 238 160Z';
const CROWN = 'M150 250C176 130 350 70 500 80C660 88 750 180 836 354L812 336C790 288 742 240 664 206C566 168 430 144 304 134C250 130 234 140 238 164L246 214Z';
const LIGHT = 'M184 168L228 146L246 226C262 262 284 292 306 350L262 338L340 446L404 546L612 632L650 712L560 692L316 594L232 516C192 452 150 400 148 336C147 270 160 206 184 168Z';
const BACK = 'M88 420C92 366 122 348 152 378C182 424 204 482 214 528L96 498Z';
const BAND1 = 'M250 240L522 304C500 334 488 370 486 400L306 350C292 304 274 268 250 240Z';
const BAND2 = 'M264 338L486 402L520 448L640 480L664 552L352 446Z';
const BAND3 = 'M356 456L666 558L706 648L612 630L406 544Z';
const ARM = 'M562 386C590 374 622 364 650 361L842 352C852 368 856 388 860 410L726 411L722 452L636 438L632 479L566 474Z';
const LENS = 'M724 411L860 409C876 450 886 500 890 548L738 506C724 478 720 442 724 411Z';
const CHIN = 'M640 504L704 520L772 660L762 556L906 604C916 650 900 704 884 752L790 720Z';

const f = (d, c, x = '') => `<path d="${d}" fill="${c}" ${x}/>`;
const l = (d, c, w, x = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" ${x}/>`;
const stop = (o, c, a = 1) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`;
const lin = (id, x1, y1, x2, y2, ...s) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${s.join('')}</linearGradient>`;
const A = 'var(--a)', D = 'var(--d)', W = 'var(--w)', P = 'var(--p)';
// Our own mark: a pair of forward arrows, one set on each blade.
const mark = (x, y) => `<g transform="translate(${x} ${y}) rotate(15) skewX(-24)">${l('M0 0H54M16 12H46M66 -14L88 4L66 22M92 -14L114 4L92 22', W, 4.5, 'opacity=".75"')}</g>`;

const DEFS = `<defs>
  <clipPath id="lidclip"><path d="${SHELL}"/></clipPath><clipPath id="lidwin"><path d="${WINDOW}"/></clipPath><clipPath id="lidlens"><path d="${LENS}"/></clipPath>
  ${lin('l-crown', 480, 80, 520, 240, stop(0, '#fff', .38), stop(.4, '#fff', .05), stop(1, '#000', .3))}
  ${lin('l-band', 400, 250, 360, 400, stop(0, '#fff', .2), stop(.35, '#fff', 0), stop(1, '#000', .5))}
  ${lin('l-fade', 360, 340, 620, 620, stop(0, '#000', .08), stop(1, '#000', .72))}
  ${lin('l-light', 180, 190, 520, 690, stop(0, '#fff', .55), stop(.3, '#000', 0), stop(.55, '#000', .2), stop(.8, '#fff', .12), stop(1, '#000', .22))}
  ${lin('l-chin', 720, 560, 900, 720, stop(0, '#000', .2), stop(.35, '#fff', .4), stop(.7, '#000', .06), stop(1, '#000', .34))}
  ${lin('l-arm', 600, 360, 630, 480, stop(0, '#FDFDFD'), stop(.3, '#D4D6D9'), stop(.55, '#F4F4F5'), stop(1, '#8D9095'))}
  ${lin('l-steel', 640, 0, 860, 0, stop(0, '#fff', 0), stop(.4, '#6E7278', .6), stop(.62, '#fff', .7), stop(.85, '#fff', .1), stop(1, '#50545A', .5))}
  ${lin('l-lens', 722, 0, 888, 0, stop(0, '#000', .55), stop(.16, '#000', .1), stop(.3, '#fff', .62), stop(.4, '#fff', .12), stop(.54, '#000', .2), stop(.68, '#fff', .42), stop(.8, '#000', .05), stop(1, '#000', .62))}
  ${lin('l-rim', 80, 420, 330, 420, stop(0, '#000', .55), stop(.4, '#000', .08), stop(1, '#000', 0))}
  ${lin('l-base', 420, 600, 400, 720, stop(0, '#fff', 0), stop(.5, '#fff', .1), stop(1, '#000', .5))}
  ${lin('l-pad', 0, 660, 0, 810, stop(0, '#6D6A63'), stop(.4, '#E7E4DB'), stop(1, '#A09C92'))}
  <radialGradient id="l-win" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(520 270) rotate(12) scale(210 92)">${stop(0, '#8B9094')}${stop(.35, '#4C5054')}${stop(.75, '#1D2022')}${stop(1, '#0B0C0D')}</radialGradient>
</defs>`;

const FULL = `<symbol id="lid" viewBox="70 60 870 780">
  ${f('M176 664C172 688 196 700 236 702C290 706 350 700 358 684Z', 'url(#l-pad)')}${f('M356 682C356 706 400 712 470 722C560 738 640 770 690 780C712 776 716 756 712 742Z', 'url(#l-pad)')}${f('M708 742C700 776 702 800 740 810C790 820 846 818 860 788Z', 'url(#l-pad)')}
  <g clip-path="url(#lidclip)">
    ${f('M0 0H1000V900H0Z', D)}
    ${f('M96 520L232 560L360 640L640 700L860 780V900H60Z', A, 'opacity=".3"')}${f('M108 548L214 590L300 672H170Z', A, 'opacity=".45"')}
    ${f(BACK, W)}${f('M150 480C176 484 196 494 212 522L214 532L164 516Z', P, 'opacity=".55"')}
    ${l('M108 508L206 546', W, 4, 'opacity=".7"')}
    ${f('M92 360C100 320 112 296 126 284L158 380C132 350 106 350 92 392Z', D)}
    ${f(LIGHT, W)}${f(LIGHT, 'url(#l-light)')}
    ${f('M172 300C210 300 252 318 274 330L268 372C262 392 232 388 196 386C176 360 170 330 172 300Z', '#000', 'opacity=".1"')}${l('M196 386C236 388 260 394 266 372L272 322', '#000', 3, 'opacity=".4"')}
    ${f('M186 312L306 350L262 338L330 428L300 412C262 372 220 340 186 312Z', '#000', 'opacity=".22"')}
    ${f('M232 440C300 452 350 500 404 546L612 632L624 656L380 584C320 560 262 500 232 440Z', '#fff', 'opacity=".3"')}
    ${f(BAND1, A)}${f(BAND1, 'url(#l-band)')}${f('M262 250L520 310L510 326L276 270Z', '#fff', 'opacity=".2"')}
    ${f(BAND2, A)}${f(BAND2, 'url(#l-fade)')}${f(BAND3, A)}${f(BAND3, 'url(#l-fade)')}${f(BAND3, '#000', 'opacity=".28"')}
    ${l('M250 240C274 268 292 304 306 350L486 400', W, 5)}${l('M264 338L352 446L664 552', W, 5)}${l('M356 456L406 544L612 630L676 650', W, 5)}${l('M392 478L640 566', W, 2.500, 'opacity=".6"')}
    ${mark(318, 296)}${mark(380, 402)}${mark(448, 508)}
    ${f(CROWN, A)}${f(CROWN, 'url(#l-crown)')}
    ${f('M430 96C520 92 600 112 640 140C600 138 540 124 500 122Z', '#fff', 'opacity=".28"')}${f('M620 104C700 140 760 210 806 300L826 350C780 280 700 180 620 104Z', W)}${l('M596 104C690 150 750 214 800 306', D, 4, 'opacity=".5"')}
    ${f('M180 186L236 150L246 214L196 206Z', D)}${f('M184 182L232 152L234 166L194 190Z', W, 'opacity=".5"')}
    ${l(WINDOW, W, 24)}${l('M246 238C420 286 620 332 824 352', D, 9)}${l('M300 126C430 134 570 158 672 200', D, 3.500, 'opacity=".65"')}
    ${f(WINDOW, '#0B0C0D')}<g clip-path="url(#lidwin)">${f('M300 160H820V340H300Z', 'url(#l-win)')}${f('M238 130H420C350 170 300 200 290 236H238Z', '#050607', 'opacity=".7"')}${f('M560 168C660 190 740 240 790 320L740 316C700 250 640 200 560 168Z', '#fff', 'opacity=".1"')}${l('M256 152C420 152 600 190 700 236', '#fff', 4, 'opacity=".22"')}</g>
    ${f(CHIN, W)}${f(CHIN, 'url(#l-chin)')}${f('M704 520L896 566L908 612C860 590 820 566 762 556L774 656Z', D)}${f('M724 530L892 570L898 588L748 548Z', A, 'opacity=".5"')}
    ${l('M668 520L764 698L790 716', P, 8)}${l('M800 620C840 636 876 644 908 648M806 654C840 668 870 676 902 680', '#000', 2.500, 'opacity=".28"')}
    ${l('M318 574L506 638', P, 10)}${l('M524 643L530 646M542 649L548 652M560 655L566 658', P, 10)}
    ${f('M60 560C160 610 400 620 880 720V900H60Z', 'url(#l-base)')}${f('M70 60H340V700H70Z', 'url(#l-rim)')}
    ${l('M180 660C400 676 640 720 866 786', '#08090A', 22)}${l('M196 644C400 660 640 702 872 766', '#fff', 2.500, 'opacity=".25"')}
  </g>
  <circle cx="270" cy="564" r="44" fill="${D}"/><circle cx="270" cy="564" r="42" fill="${A}" opacity=".75"/><circle cx="264" cy="560" r="27" fill="${D}"/><circle cx="262" cy="564" r="13" fill="#0B0C0D"/>${l('M234 546C242 530 258 524 276 526', '#fff', 4, 'opacity=".5"')}<circle cx="266" cy="568" r="5" fill="#A9ADB2"/>
  ${f('M482 408C486 366 490 338 502 318C516 298 548 298 560 320C568 340 580 350 604 356L572 452C536 448 486 438 482 408Z', '#0B0C0D')}
  ${f('M494 404C496 368 500 344 510 326C520 310 544 310 552 326C560 348 576 358 594 362L566 438C536 436 496 428 494 404Z', P)}${f('M494 404C496 388 498 372 502 356L582 372L566 438C536 436 496 428 494 404Z', A, 'opacity=".75"')}
  <circle cx="530" cy="346" r="27" fill="${D}"/><circle cx="530" cy="346" r="24" fill="${A}"/>${f('M516 338L530 330L544 338V354L530 362L516 354Z', D)}<rect x="502" y="382" width="62" height="38" rx="18" fill="#0B0C0D"/>${l('M516 394H548', '#8E9399', 5)}
  ${f('M634 440L724 452L738 506L891 548L890 560L566 478Z', '#121316')}${f('M640 444L722 456L732 494L644 470Z', P, 'opacity=".28"')}
  ${f(LENS, 'var(--v)')}<g clip-path="url(#lidlens)">${f('M790 400H900V560H790Z', 'var(--u)')}${f('M760 400H800V560H760Z', 'var(--u)', 'opacity=".5"')}${f('M700 400H900V560H700Z', 'url(#l-lens)')}</g>${l('M738 506L890 548', '#0B0C0D', 9)}
  ${f(ARM, 'url(#l-arm)')}${f('M650 361L842 352C852 368 856 388 860 410L726 411L722 452L636 438Z', 'url(#l-steel)')}${l('M566 388C592 376 622 366 650 363L840 354', '#fff', 4, 'opacity=".9"')}<circle cx="598" cy="430" r="18" fill="#0B0C0D"/>${l('M584 440C592 450 606 450 614 440', '#fff', 3, 'opacity=".6"')}
  ${l('M636 438L632 479', '#50545A', 3)}
</symbol>`;

// The same helmet for tokens and lists, where only the big shapes can be read.
const SMALL = `<symbol id="lid-s" viewBox="62 52 880 780">
  <path d="${SHELL}" fill="#0B0C0D" stroke="#0B0C0D" stroke-width="46" stroke-linejoin="round"/>
  <g clip-path="url(#lidclip)">
    ${f('M0 0H1000V900H0Z', D)}${f(BACK, W)}${f(LIGHT, W)}${f('M250 240L600 310L700 650L406 546L264 338Z', A)}${f('M232 516L404 546L612 632L660 720L316 620Z', W)}
    ${f(CROWN, A)}${f(CROWN, 'url(#l-crown)')}${l(WINDOW, W, 44)}${f(WINDOW, '#0B0C0D')}${l('M360 184C470 194 580 220 660 258', '#8B9094', 20, 'opacity=".75"')}
    ${f(CHIN, W)}${l('M676 524L772 704', P, 24)}${f('M90 590C260 640 600 660 900 760V900H90Z', D)}
  </g>
  ${f('M560 470L890 560L846 352L562 386Z', '#0B0C0D')}${f(LENS, 'var(--v)')}${f('M724 411H780V518L738 506Z', '#000', 'opacity=".35"')}${f('M800 411H832V532L800 524Z', '#fff', 'opacity=".6"')}${f(ARM, '#E9EAEC')}<circle cx="600" cy="428" r="22" fill="#0B0C0D"/>
</symbol>`;

export const lidSheet = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">${DEFS}${FULL}${SMALL}</svg>`;
