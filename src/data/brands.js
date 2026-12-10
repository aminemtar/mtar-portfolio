/* Company and school visuals, shared by the project covers, the experience timeline and education. */
const asset = (path) => `${import.meta.env.BASE_URL}${path}`;

export const LOGOS = {
  smart: asset('logos/smart.png'),
  orange: asset('logos/orange.png'),
  ooredoo: asset('logos/ooredoo.png'),
  cloud: asset('logos/cloud.png'),
  esprit: asset('logos/esprit.png'),
};

/* Keyed by the company name used in translations.jsx (the same in EN and FR) */
export const COMPANIES = {
  'Smart Conseil': { id: 'smart', accent: '#e31e26' },
  'Orange Tunisie': { id: 'orange', accent: '#fe6600' },
  'Ooredoo Tunisie': { id: 'ooredoo', accent: '#ed1c24' },
  'Cloud Monsters Tunisia': { id: 'cloud', accent: '#169bd7' },
};

/* Keyed by project id */
export const COVERS = {
  smartchef: { kind: 'app', icon: asset('logos/smartchef.jpg'), name: 'Smart Chef AI', background: 'radial-gradient(120% 140% at 15% 10%, #2f6b50 0%, #123526 55%, #0b241a 100%)', accent: '#f0a45c' },
  aura: { kind: 'app', icon: asset('logos/aura.jpg'), name: 'Aura', background: 'radial-gradient(120% 140% at 80% 0%, #4aa8ff 0%, #2456d6 50%, #12245f 100%)', accent: '#7cf2d6' },
  documind: { kind: 'app', icon: asset('logos/documind.jpg'), name: 'DocuMind AI', background: 'linear-gradient(135deg, #101a4d 0%, #2147d8 60%, #35b9f5 100%)', accent: '#ffc94d' },
  masrouf: { kind: 'app', icon: asset('logos/masrouf.jpg'), name: 'Masrouf', background: 'linear-gradient(135deg, #3d7bff 0%, #1d4fd0 55%, #122a6b 100%)', accent: '#ffd36b' },
  kalimap: { kind: 'app', icon: asset('logos/kalimap.svg'), name: 'Kalimap', background: 'radial-gradient(120% 140% at 15% 10%, #1f9d8a 0%, #0e5c63 55%, #0a3a45 100%)', accent: '#ffd36b' },
  noma: { kind: 'art', image: asset('projects/noma-1.jpg'), background: '#17163a' },
  caseline: { kind: 'art', image: asset('projects/caseline-1.jpg'), wordmark: 'CASELINE', background: '#0d0b0a' },
  smart: { kind: 'logo', logo: 'smart', background: 'linear-gradient(135deg, #ff5a5f 0%, #b3121b 100%)' },
  orange: { kind: 'bleed', logo: 'orange', background: '#fe6600' },
  ooredoo: { kind: 'logo', logo: 'ooredoo', background: 'linear-gradient(135deg, #ff4b55 0%, #c20e1a 100%)' },
  cloud: { kind: 'logo', logo: 'cloud', background: 'linear-gradient(135deg, #4fc3f7 0%, #0a6fb5 100%)' },
  devops: {
    kind: 'browser',
    image: asset('covers/devops-grafana.jpg'),
    school: 'esprit',
    background: 'linear-gradient(135deg, #4b3f8f 0%, #1d1a3a 100%)',
  },
  artie: {
    kind: 'robot',
    image: asset('covers/artie-robot.jpg'),
    phone: asset('covers/artie-app.jpg'),
    school: 'esprit',
  },
  clothy: {
    kind: 'phones',
    phones: [asset('covers/clothy-weather.jpg'), asset('covers/clothy-home.jpg')],
    school: 'esprit',
    background: 'linear-gradient(135deg, #ffb3d1 0%, #9d8bff 100%)',
  },
};
