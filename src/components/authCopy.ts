import type { AppLanguage } from '../i18n/translations';
import type { AppMode } from '../types/stage';

export interface LandingCopy {
  navShowcase: string;
  navGallery: string;
  navCapabilities: string;
  navWorkflow: string;
  navLaunchCta: string;
  kickerLeft: string;
  kickerRight: string;
  heroTitle: string;
  heroSubtitle: string;
  launchCardEyebrow: string;
  launchCardTitle: string;
  launchCardSubtitle: string;
  launchPrimaryCta: string;
  launchQuickHeading: string;
  launchModes: Array<{
    mode: AppMode;
    num: string;
    title: string;
    desc: string;
  }>;
  launchFootnote: string;
  stats: Array<{ value: string; label: string }>;
  capabilitiesTitle: string;
  capabilitiesSubtitle: string;
  capabilities: Array<{
    num: string;
    title: string;
    body: string;
    detail: string;
  }>;
  workflowTitle: string;
  workflowSteps: Array<{
    num: string;
    title: string;
    body: string;
  }>;
  closingTitle: string;
  closingBody: string;
  closingCta: string;
  footerThemeLabel: string;
  footerContactCta: string;
  footerCta: string;
  footerRights: string;
  landingReturnLabel: string;
}

export const LANDING_COPY: Record<AppLanguage, LandingCopy> = {
  en: {
    navShowcase: 'Stage Preview',
    navGallery: 'Gallery',
    navCapabilities: 'Capabilities',
    navWorkflow: 'Workflow',
    navLaunchCta: 'Launch Studio',
    kickerLeft: 'Concert Design Builder Pro',
    kickerRight: '3D Stage & Laser Studio',
    heroTitle: 'Build Arena Stages. Direct Every Laser & Cue.',
    heroSubtitle:
      'Design modular box trusses, photorealistic DJ & FOH hardware, curved LED video walls, KVANT laser rigs, and beat-synced timecode shows directly in 3D.',
    launchCardEyebrow: 'Instant browser access',
    launchCardTitle: 'Open the 3D Stage Workspace',
    launchCardSubtitle:
      'Enter the full concert builder directly — no account, no sign-in, and zero waiting.',
    launchPrimaryCta: 'Start Designing',
    launchQuickHeading: 'Or jump directly into a mode',
    launchModes: [
      {
        mode: 'builder',
        num: '01',
        title: '3D Stage Builder & RFX',
        desc: 'Assemble trusses (+*| stack), LED walls & tune any FX unit via its floating RFX control',
      },
      {
        mode: 'console',
        num: '02',
        title: 'Live Show Console',
        desc: 'Trigger drops, pyro bursts, timecode & dual displays',
      },
    ],
    launchFootnote: 'Works directly in your browser · Projects saved locally on your device',
    stats: [
      { value: '14', label: 'Stage Presets' },
      { value: '24+', label: 'Laser Projectors' },
      { value: '10', label: 'Venue Floors' },
      { value: '4K', label: 'WebM & PNG Export' },
    ],
    capabilitiesTitle: 'Built for Live Production & Previsualization',
    capabilitiesSubtitle:
      'Every stage structure, fixture, video loop, and timecode cue lives inside one interactive browser studio.',
    capabilities: [
      {
        num: '01.',
        title: 'Touring DJ Booths & FOH Hardware',
        body: 'Place accurate CDJ-3000 players, DJM-A9 mixers, line-array PA hangs, subwoofers, and grandMA3 or Resolume desks.',
        detail: '7 builder layers · Smart snap · 3D gizmo · Custom GLB import',
      },
      {
        num: '02.',
        title: 'Curved LED Video Walls & Custom Loops',
        body: 'Map unified MP4 video loops, images, and artist logos seamlessly across curved wings, cubes, hexagons, and DJ fronts.',
        detail: 'Unified wall UV mapping · Live VJ stream sync',
      },
      {
        num: '03.',
        title: 'Multi-Track Timecode Show Editor',
        body: 'Program fixture colors, laser motifs, pyro bursts, and cinema camera moves against real audio waveforms and BPM grids.',
        detail: 'Drag, split & zoom clips · Export Stage Plot PDF & 4K capture',
      },
      {
        num: '04.',
        title: '10 Venues & Atmosphere Engine',
        body: 'Stage open-air sunset festivals, black-box arenas, or waterfront mainstages with dynamic fog density, starfields, and sky gradients.',
        detail: 'Real-time day-to-night lighting & haze control',
      },
    ],
    workflowTitle: 'From Blank Arena to Full Show in Three Steps',
    workflowSteps: [
      {
        num: '01',
        title: 'Launch Studio Instantly',
        body: 'Open the full 3D workspace in one click with no sign-up or external database required.',
      },
      {
        num: '02',
        title: 'Build & Calibrate',
        body: 'Start from a blank arena or 14 ready presets, then align mirrors, occlusion, and DMX patches.',
      },
      {
        num: '03',
        title: 'Run Live or Record',
        body: 'Sequence tracks on the timecode timeline, link a second display, or record 4K show captures.',
      },
    ],
    closingTitle: 'Step onto your 3D stage.',
    closingBody:
      'Open the full concert stage builder right now in your browser — no account or install required.',
    closingCta: 'Launch Studio',
    footerThemeLabel: 'Theme',
    footerContactCta: 'Contact / Feedback',
    footerCta: 'Launch Studio',
    footerRights: 'CDBPRO — Concert Design Builder Pro',
    landingReturnLabel: 'Welcome Page',
  },
  ar: {
    navShowcase: 'معاينة المسرح',
    navGallery: 'المعرض',
    navCapabilities: 'الإمكانيات',
    navWorkflow: 'آلية العمل',
    navLaunchCta: 'ابدأ التصميم',
    kickerLeft: 'Concert Design Builder Pro',
    kickerRight: 'استوديو تصميم المسارح والليزر 3D',
    heroTitle: 'صمّم مسارح الحفلات. أخرج كل شعاع ليزر وإيقاع.',
    heroSubtitle:
      'ابنِ هياكل التراس الاحترافية، وأجهزة الـ DJ والـ FOH الواقعية، وشاشات LED المنحنية، وأنظمة ليزر KVANT، وعروض Timecode متزامنة مع الموسيقى مباشرة بصيغة ثلاثية الأبعاد.',
    launchCardEyebrow: 'دخول فوري ومباشر',
    launchCardTitle: 'افتح مساحة تصميم الحفلات 3D',
    launchCardSubtitle:
      'انتقل مباشرة إلى أداة بناء المسارح الكاملة بدون تسجيل دخول أو إيميل أو كلمة مرور.',
    launchPrimaryCta: 'ابدأ التصميم الآن',
    launchQuickHeading: 'أو ادخل مباشرة إلى أحد الأوضاع',
    launchModes: [
      {
        mode: 'builder',
        num: '01',
        title: 'بناء المسرح 3D و RFX',
        desc: 'تركيب وتكرار التراس (+*|) وضبط أي ليزر أو إضاءة أو شاشة عبر زر RFX العائم',
      },
      {
        mode: 'console',
        num: '02',
        title: 'لوحة العرض الحية',
        desc: 'تشغيل الـ Drop والنار والتايم كود وربط شاشتين',
      },
    ],
    launchFootnote: 'يعمل مباشرة من المتصفح · تُحفظ مشاريعك محلياً على جهازك',
    stats: [
      { value: '14', label: 'مسرحاً جاهزاً' },
      { value: '24+', label: 'جهاز ليزر' },
      { value: '10', label: 'أرضيات واقعية' },
      { value: '4K', label: 'تصدير فيديو وصور' },
    ],
    capabilitiesTitle: 'مصمّم للإنتاج الحي والمعاينة الهندسية',
    capabilitiesSubtitle:
      'كل هيكل مسرحي وجهاز إضاءة وفيديو شاشة ومقطع تايم كود يعمل داخل استوديو تفاعلي واحد.',
    capabilities: [
      {
        num: '01.',
        title: 'أجهزة DJ وكونسولات FOH واقعية',
        body: 'ضع مشغلات CDJ-3000 وميكسر DJM-A9 وسماعات Line Array والسبوفر وكونسولات grandMA3 وResolume بتفاصيل دقيقة.',
        detail: '7 طبقات تحكم · التقاط ذكي · محاور 3D · استيراد ملفات GLB',
      },
      {
        num: '02.',
        title: 'شاشات LED منحنية وفيديوهات مخصصة',
        body: 'وزّع فيديوهات MP4 والصور وشعار الفنان بسلاسة على الأجنحة المنحنية والمكعبات والأشكال السداسية.',
        detail: 'توزيع UV موحّد للشاشة · بث VJ مباشر',
      },
      {
        num: '03.',
        title: 'محرر Timecode متعدد المسارات',
        body: 'برمج الألوان وأشكال الليزر والنار وحركة الكاميرا السينمائية بدقة على موجات الصوت وشبكة الإيقاع BPM.',
        detail: 'قص وتحريك وتمديد المقاطع · تقارير Stage Plot PDF وتصوير 4K',
      },
      {
        num: '04.',
        title: '10 ساحات ومحرك أجواء متكامل',
        body: 'صمّم مهرجانات مفتوحة عند الغروب أو صالات مغلقة أو مسارح ساحلية مع تحكم كامل بالضباب والنجوم وتدرّجات السماء.',
        detail: 'تغيير فوري للإضاءة من النهار إلى الليل',
      },
    ],
    workflowTitle: 'من مساحة فارغة إلى عرض متكامل في ثلاث خطوات',
    workflowSteps: [
      {
        num: '01',
        title: 'افتح الاستوديو فوراً',
        body: 'اضغط للبدء والدخول المباشر إلى مساحة العمل ثلاثية الأبعاد بدون إنشاء حساب.',
      },
      {
        num: '02',
        title: 'ابنِ وعاير المسرح',
        body: 'ابدأ من مساحة فارغة أو من 14 مسرحاً جاهزاً واضبط المرايا وقنوات DMX.',
      },
      {
        num: '03',
        title: 'شغّل العرض أو سجّله',
        body: 'نسّق العرض على التايم كود، اربط شاشة عرض ثانية، أو التقط فيديو 4K.',
      },
    ],
    closingTitle: 'ابدأ بناء مسرحك ثلاثي الأبعاد الآن.',
    closingBody:
      'افتح أداة تصميم الحفلات الكاملة مباشرة من المتصفح بضغطة واحدة بدون تسجيل.',
    closingCta: 'تشغيل الاستوديو',
    footerThemeLabel: 'المظهر',
    footerContactCta: 'تواصل معنا / إرسال ملاحظة',
    footerCta: 'ابدأ التصميم',
    footerRights: 'CDBPRO — Concert Design Builder Pro',
    landingReturnLabel: 'الواجهة الرئيسية',
  },
  fr: {
    navShowcase: 'Aperçu',
    navGallery: 'Galerie',
    navCapabilities: 'Fonctionnalités',
    navWorkflow: 'Parcours',
    navLaunchCta: 'Lancer le Studio',
    kickerLeft: 'Concert Design Builder Pro',
    kickerRight: 'Studio Scène 3D & Laser',
    heroTitle: 'Créez vos Scènes. Dirigez chaque Laser & Cue.',
    heroSubtitle:
      'Assemblez ponts modulaires, régies DJ & FOH réalistes, murs LED courbes, lasers KVANT et shows timecode synchronisés au rythme directement en 3D.',
    launchCardEyebrow: 'Accès direct dans le navigateur',
    launchCardTitle: 'Ouvrir l’espace Scène 3D',
    launchCardSubtitle:
      'Lancez immédiatement l’éditeur complet — sans compte, sans connexion et sans attente.',
    launchPrimaryCta: 'Lancer le Studio',
    launchQuickHeading: 'Ou ouvrir directement un mode',
    launchModes: [
      {
        mode: 'builder',
        num: '01',
        title: 'Éditeur de Scène 3D & RFX',
        desc: 'Ponts (+*|), murs LED et réglage RFX contextuel par appareil',
      },
      {
        mode: 'console',
        num: '02',
        title: 'Console Live',
        desc: 'Drops, pyro, timecode et double écran sans fil',
      },
    ],
    launchFootnote: 'Fonctionne hors connexion · Projets enregistrés localement sur votre appareil',
    stats: [
      { value: '14', label: 'Scènes Prêtes' },
      { value: '24+', label: 'Lasers Pro' },
      { value: '10', label: 'Sols PBR' },
      { value: '4K', label: 'Export WebM/PNG' },
    ],
    capabilitiesTitle: 'Pensé pour la Production Live & la Prévisualisation',
    capabilitiesSubtitle:
      'Chaque structure, projecteur, boucle vidéo et cue timecode réunis dans un seul studio 3D.',
    capabilities: [
      {
        num: '01.',
        title: 'Régies DJ & Pupitres FOH Réalistes',
        body: 'Intégrez CDJ-3000, mixeurs DJM-A9, enceintes Line Array, caissons et pupitres grandMA3 ou Resolume.',
        detail: '7 calques · Aimantage · Gizmo 3D · Import GLB',
      },
      {
        num: '02.',
        title: 'Murs LED Courbes & Boucles MP4',
        body: 'Projetez vos vidéos MP4, visuels et logos artiste sans couture sur ailes courbes, cubes et hexagones.',
        detail: 'Mapping UV unifié · Flux VJ en direct',
      },
      {
        num: '03.',
        title: 'Éditeur Timecode Multipiste',
        body: 'Programmez couleurs, motifs laser, pyro et caméras sur la forme d’onde audio réelle et la grille BPM.',
        detail: 'Découpe & glisser-déposer · PDF Stage Plot & capture 4K',
      },
      {
        num: '04.',
        title: '10 Lieux & Moteur d’Atmosphère',
        body: 'Créez des festivals en plein air, des arènes indoor ou des scènes côtières avec brouillard volumétrique et ciels évolutifs.',
        detail: 'Contrôle en temps réel jour-nuit et brume',
      },
    ],
    workflowTitle: 'De la Scène Vide au Show Complet en Trois Étapes',
    workflowSteps: [
      {
        num: '01',
        title: 'Lancer Instantanément',
        body: 'Ouvrez l’espace 3D complet en un clic, sans inscription ni base externe.',
      },
      {
        num: '02',
        title: 'Construire & Calibrer',
        body: 'Partez de zéro ou de 14 scènes prêtes, puis réglez miroirs, occlusion et patch DMX.',
      },
      {
        num: '03',
        title: 'Jouer ou Enregistrer',
        body: 'Séquencez sur la timeline, liez un second écran ou enregistrez vos shows en 4K.',
      },
    ],
    closingTitle: 'Prenez place sur votre scène 3D.',
    closingBody:
      'Ouvrez immédiatement l’éditeur complet dans votre navigateur — sans compte requis.',
    closingCta: 'Lancer le Studio',
    footerThemeLabel: 'Thème',
    footerContactCta: 'Contact / Avis',
    footerCta: 'Lancer le Studio',
    footerRights: 'CDBPRO — Concert Design Builder Pro',
    landingReturnLabel: 'Page d’accueil',
  },
  de: {
    navShowcase: 'Vorschau',
    navGallery: 'Galerie',
    navCapabilities: 'Funktionen',
    navWorkflow: 'Ablauf',
    navLaunchCta: 'Studio starten',
    kickerLeft: 'Concert Design Builder Pro',
    kickerRight: '3D-Bühnen- & Laser-Studio',
    heroTitle: 'Baue Arena-Bühnen. Steuere jeden Laser & Cue.',
    heroSubtitle:
      'Konstruiere modulare Traversen, fotorealistische DJ- & FOH-Hardware, gebogene LED-Wände, KVANT-Laser und taktgenaue Timecode-Shows direkt in 3D.',
    launchCardEyebrow: 'Sofortiger Browser-Zugriff',
    launchCardTitle: '3D-Bühnenstudio öffnen',
    launchCardSubtitle:
      'Starte direkt im kompletten Konzert-Builder — ohne Konto, ohne Login und ohne Wartezeit.',
    launchPrimaryCta: 'Studio starten',
    launchQuickHeading: 'Oder direkt in einen Modus wechseln',
    launchModes: [
      {
        mode: 'builder',
        num: '01',
        title: '3D Stage Builder & RFX',
        desc: 'Traversen (+*|), LED-Wände und schwebende RFX-Gerätesteuerung',
      },
      {
        mode: 'console',
        num: '02',
        title: 'Live-Konsole',
        desc: 'Drops, Pyro, Timecode & Dual-Screen steuern',
      },
    ],
    launchFootnote: 'Direkt im Browser · Projekte werden lokal auf deinem Gerät gespeichert',
    stats: [
      { value: '14', label: 'Bühnen-Presets' },
      { value: '24+', label: 'Laser-Modelle' },
      { value: '10', label: 'PBR-Böden' },
      { value: '4K', label: 'WebM & PNG' },
    ],
    capabilitiesTitle: 'Entwickelt für Live-Produktion & Previs',
    capabilitiesSubtitle:
      'Jede Traverse, jeder Scheinwerfer, Videoloop und Timecode-Cue in einem interaktiven 3D-Studio.',
    capabilities: [
      {
        num: '01.',
        title: 'Touring-DJ-Booths & FOH-Hardware',
        body: 'Platziere präzise CDJ-3000 Player, DJM-A9 Mixer, Line-Array-PA, Subwoofer sowie grandMA3- & Resolume-Pulte.',
        detail: '7 Ebenen · Smart Snap · 3D-Gizmo · GLB-Import',
      },
      {
        num: '02.',
        title: 'Gebogene LED-Wände & MP4-Loops',
        body: 'Mappe eigene MP4-Videos, Bilder und Artist-Logos nahtlos über Curved Wings, Cubes und Hexagone.',
        detail: 'Nahtloses UV-Mapping · Live-VJ-Stream',
      },
      {
        num: '03.',
        title: 'Mehrspur-Timecode-Editor',
        body: 'Programmiere Farben, Lasermotive, Pyro und Kamerafahrten exakt auf Audio-Wellenform und BPM-Raster.',
        detail: 'Schneiden & Verschieben · Stage-Plot-PDF & 4K-Aufnahme',
      },
      {
        num: '04.',
        title: '10 Venues & Atmosphären-Engine',
        body: 'Inszeniere Open-Air-Festivals, Arenen oder Uferbühnen mit dynamischem Nebel, Sternenhimmel und Tageszeit-Übergängen.',
        detail: 'Echtzeit-Tag/Nacht-Licht & Haze-Steuerung',
      },
    ],
    workflowTitle: 'In Drei Schritten zur Fertigen Show',
    workflowSteps: [
      {
        num: '01',
        title: 'Sofort starten',
        body: 'Öffne den 3D-Arbeitsbereich mit einem Klick — ohne Konto oder externe Datenbank.',
      },
      {
        num: '02',
        title: 'Bauen & Kalibrieren',
        body: 'Leer starten oder aus 14 Presets wählen, dann Spiegel, Okklusion und DMX ausrichten.',
      },
      {
        num: '03',
        title: 'Live fahren & aufnehmen',
        body: 'Auf der Timeline sequenzieren, Zweitdisplay koppeln oder 4K-Videos exportieren.',
      },
    ],
    closingTitle: 'Betritt deine 3D-Bühne.',
    closingBody:
      'Öffne den kompletten Stage Builder sofort im Browser — ganz ohne Anmeldung.',
    closingCta: 'Studio starten',
    footerThemeLabel: 'Design',
    footerContactCta: 'Kontakt / Feedback',
    footerCta: 'Studio starten',
    footerRights: 'CDBPRO — Concert Design Builder Pro',
    landingReturnLabel: 'Startseite',
  },
};
