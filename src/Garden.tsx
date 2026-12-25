/** 以月洞门、冰裂纹花窗和重檐廊亭，给手卷一层轻淡的园林借景。 */
export function GardenWindow() {
  return <svg className="garden-window" viewBox="0 0 680 680" fill="none" aria-hidden="true">
    <defs>
      <clipPath id="garden-moon"><circle cx="340" cy="340" r="292" /></clipPath>
      <linearGradient id="garden-wash" x1="340" y1="180" x2="340" y2="640" gradientUnits="userSpaceOnUse">
        <stop stopColor="currentColor" stopOpacity="0" /><stop offset=".8" stopColor="currentColor" stopOpacity=".055" />
      </linearGradient>
    </defs>
    <circle className="garden-ring" cx="340" cy="340" r="303" />
    <circle className="garden-ring garden-ring--inner" cx="340" cy="340" r="292" />
    <g clipPath="url(#garden-moon)">
      <circle cx="340" cy="340" r="292" fill="url(#garden-wash)" />
      <path className="garden-lattice" d="M44 235L168 196L204 62M168 196L242 271L180 340L49 327M242 271L317 180L283 40M317 180L429 208L473 73M429 208L478 319L626 288M478 319L442 404L621 433M442 404L333 357L249 426L150 376L67 454" />
      <g className="garden-pavilion">
        <path fill="currentColor" opacity=".33" d="M385 492L410 498L420 505H568L581 497L600 487Q537 480 502 453Q459 483 385 492Z"/>
        <path d="M412 496H578 M417 501H576 M427 506V554 M566 504V554 M415 553H576" />
        {Array.from({length: 12}, (_, i) => <path key={i} opacity=".7" d={`M${420+i*14} 557v-17h10v17m-12-13h14`} />)}
        <path strokeWidth="2.8" d="M409 490v69M581 488v71M457 489v71M539 489v71" />
        <path strokeWidth="2" fill="currentColor" d="M495 431Q500 425 500 411Q501 425 506 431Z" />
        <path d="M375 465Q407 489 499 426Q538 467 614 466" strokeWidth="2" />
        <path d="M381 484C427 477 470 459 501 428C519 453 552 472 608 478L600 488C555 489 518 480 501 468C477 484 431 493 382 492Z" fill="currentColor" />
        <path stroke="var(--paper)" opacity=".66" strokeWidth="1.25" d="M390 487Q458 482 501 457Q544 482 600 483M418 479Q462 473 501 445Q536 473 580 476" />
        <path d="M412 491L412 564M580 488L580 564M455 488L455 564M539 486L539 564M401 560H594M397 566H600M414 513H581" />
        <path d="M384 478L377 467M605 477L615 466M495 433L500 420L506 433" />
        <path d="M390 563V542M399 563V542M407 563V542M587 563V542M595 563V542M603 563V542M386 542H411M582 542H608" />
        <path d="M331 572C360 537 389 534 416 565M310 587C351 540 389 538 432 576M315 584V567M330 568V551M349 555V540" />
      </g>
      <path className="garden-water" d="M273 592H555M320 605H599M287 618H531M360 630H578M432 580H620" />
    </g>
  </svg>;
}

/** WebGL 不可用时仍保留山水。 */
export function LandscapeFallback() {
  return <div className="landscape-fallback" aria-hidden="true">
    <svg viewBox="0 0 1600 750" preserveAspectRatio="none">
      <defs><filter id="mist-edge" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".02 .06" numOctaves="3" seed="7" /><feDisplacementMap in="SourceGraphic" scale="8" /><feGaussianBlur stdDeviation=".6" /></filter><linearGradient id="mist-mountain" x1="0" y1="0" x2="0" y2="1"><stop stopColor="currentColor" stopOpacity=".18" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
      <circle className="landscape-moon" cx="650" cy="235" r="72" />
      <path filter="url(#mist-edge)" fill="url(#mist-mountain)" d="M0 538L76 475L133 498L232 399L289 435L382 355L446 418L527 391L621 470L687 434L757 481L818 415L915 301L960 356L1036 265L1108 341L1160 313L1240 422L1305 378L1381 437L1483 338L1600 451V750H0Z" />
      <path filter="url(#mist-edge)" fill="url(#mist-mountain)" opacity=".6" d="M0 619L94 564L172 587L265 534L332 570L420 511L492 560L558 550L651 614L730 568L819 597L922 523L999 565L1078 497L1160 556L1223 525L1331 591L1424 529L1511 576L1600 540V750H0Z" />
    </svg>
  </div>;
}
