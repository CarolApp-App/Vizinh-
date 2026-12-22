import {
  AlertCategory,
  AlertItem,
  ChatMessage,
  EmergencyContact,
  NeighborGroup,
  PetListing,
  UserProfile,
} from '../types/vizinho';

// Exact generated asset paths from Phase 1
export const IMAGES = {
  petGolden: '/src/assets/images/pet_golden_dog_1797948510764.jpg',
  petCalico: '/src/assets/images/pet_calico_cat_1797948511274.jpg',
  petDachshund: '/src/assets/images/pet_dachshund_dog_1797948511075.jpg',
  petBeagle: '/src/assets/images/pet_beagle_puppy_1797948511244.jpg',
  alertTree: '/src/assets/images/alert_fallen_tree_1797948511059.jpg',
  alertRoadWork: '/src/assets/images/alert_road_work_1797948512689.jpg',
};

const now = Date.now();
const minsAgo = (m: number) => new Date(now - m * 60_000).toISOString();

export const NEIGHBORHOOD_STREETS = [
  'Rua Harmonia',
  'Rua Aspicuelta',
  'Rua Girassol',
  'Rua Purpurina',
  'Rua Fradique Coutinho',
  'Rua Mourato Coelho',
  'Rua Wisard',
  'Rua Fidalga',
  'Rua Simão Álvares',
  'Praça Benedito Calixto',
];

export const STREET_COORDS: Record<string, { x: number; y: number; dist: number }> = {
  'Rua Harmonia': { x: 48, y: 42, dist: 140 },
  'Rua Aspicuelta': { x: 61, y: 38, dist: 310 },
  'Rua Girassol': { x: 35, y: 55, dist: 380 },
  'Rua Purpurina': { x: 44, y: 63, dist: 460 },
  'Rua Fradique Coutinho': { x: 67, y: 58, dist: 640 },
  'Rua Mourato Coelho': { x: 54, y: 74, dist: 790 },
  'Rua Wisard': { x: 26, y: 34, dist: 880 },
  'Rua Fidalga': { x: 32, y: 26, dist: 960 },
  'Rua Simão Álvares': { x: 77, y: 30, dist: 1450 },
  'Praça Benedito Calixto': { x: 78, y: 73, dist: 1850 },
};

export const INITIAL_USER: UserProfile = {
  name: 'Camila Duarte',
  initials: 'CD',
  neighborhood: 'Vila Madalena',
  baseStreet: 'Rua Harmonia',
  radiusMeters: 1000,
  emergencyContacts: [
    { name: 'Rafael Duarte', phone: '(11) 98412-3310', relation: 'Cônjuge' },
    { name: 'Helena Duarte', phone: '(11) 99124-0891', relation: 'Mãe' },
    { name: 'Marcos Ribeiro', phone: '(11) 97230-5514', relation: 'Síndico' },
  ],
  notifications: {
    seguranca: true,
    sos: true,
    pets: true,
    obras: false,
    clima: true,
    servicos: true,
  },
};

export const INITIAL_ALERTS: AlertItem[] = [
  {
    id: 'alt-1',
    category: 'seguranca',
    subcategory: 'Atividade suspeita',
    title: 'Dois indivíduos observando portões na esquina',
    description:
      'Passaram devagar duas vezes de moto sem placa perto da saída da padaria. Já avisei o vigia do quarteirão.',
    streetName: 'Rua Aspicuelta',
    neighborhood: 'Vila Madalena',
    distanceMeters: 280,
    createdAt: minsAgo(8),
    status: 'ativo',
    authorName: 'Marcelo T.',
    authorInitials: 'MT',
    location: { x: 60, y: 37, lat: -23.5561, lng: -46.6914 },
    confirmations: 7,
    stillActiveVotes: 4,
    resolvedVotes: 0,
    falseAlarmVotes: 0,
  },
  {
    id: 'alt-2',
    category: 'clima',
    subcategory: 'Queda de árvore/galho',
    title: 'Galho grande caído ocupa meia pista',
    description:
      'Após a chuva da manhã, um galho caiu próximo à faixa de pedestres. Carros passam apenas pela esquerda com cuidado.',
    streetName: 'Rua Girassol',
    neighborhood: 'Vila Madalena',
    distanceMeters: 360,
    createdAt: minsAgo(24),
    status: 'ativo',
    photoUrl: IMAGES.alertTree,
    photoAlt: 'Galho de árvore caído parcialmente sobre a pista molhada após chuva',
    authorName: 'Patrícia L.',
    authorInitials: 'PL',
    location: { x: 35, y: 55, lat: -23.5579, lng: -46.6942 },
    confirmations: 11,
    stillActiveVotes: 6,
    resolvedVotes: 1,
    falseAlarmVotes: 0,
  },
  {
    id: 'alt-3',
    category: 'pets',
    subcategory: 'Animal perdido',
    title: 'Pipoca — vira-lata caramelo de coleira azul-petróleo',
    description:
      'Assustou-se com o barulho de obra e saiu pela garagem perto da praça. É muito dócil e atende pelo nome.',
    streetName: 'Rua Harmonia',
    neighborhood: 'Vila Madalena',
    distanceMeters: 190,
    createdAt: minsAgo(41),
    status: 'ativo',
    photoUrl: IMAGES.petGolden,
    photoAlt: 'Cachorro vira-lata caramelo com coleira azul-petróleo em calçada arborizada',
    authorName: 'Juliana M.',
    authorInitials: 'JM',
    location: { x: 43, y: 40, lat: -23.5554, lng: -46.6921 },
    confirmations: 14,
    stillActiveVotes: 5,
    resolvedVotes: 0,
    falseAlarmVotes: 0,
    petId: 'pet-1',
  },
  {
    id: 'alt-4',
    category: 'obras',
    subcategory: 'Obra na pista',
    title: 'Recapeamento com faixa bloqueada até 17h',
    description:
      'Equipe da prefeitura com cones e escavadeira. Recomendado desviar pela Rua Purpurina no horário de escola.',
    streetName: 'Rua Fradique Coutinho',
    neighborhood: 'Vila Madalena',
    distanceMeters: 620,
    createdAt: minsAgo(75),
    status: 'ativo',
    photoUrl: IMAGES.alertRoadWork,
    photoAlt: 'Manutenção asfáltica com cones laranjas em rua residencial',
    authorName: 'André S.',
    authorInitials: 'AS',
    location: { x: 67, y: 58, lat: -23.5592, lng: -46.6897 },
    confirmations: 9,
    stillActiveVotes: 3,
    resolvedVotes: 0,
    falseAlarmVotes: 0,
  },
  {
    id: 'alt-5',
    category: 'servicos',
    subcategory: 'Falta de iluminação pública',
    title: 'Três postes apagados no trecho próximo ao parque',
    description:
      'A iluminação não acendeu ontem à noite. Protocolo aberto na concessionária; quem passar a pé redobre atenção.',
    streetName: 'Rua Purpurina',
    neighborhood: 'Vila Madalena',
    distanceMeters: 470,
    createdAt: minsAgo(155),
    status: 'verificacao',
    authorName: 'Fernanda R.',
    authorInitials: 'FR',
    location: { x: 45, y: 64, lat: -23.5588, lng: -46.6931 },
    confirmations: 6,
    stillActiveVotes: 2,
    resolvedVotes: 0,
    falseAlarmVotes: 0,
  },
  {
    id: 'alt-6',
    category: 'clima',
    subcategory: 'Ponto de alagamento',
    title: 'Lâmina d’água no bueiro próxima à baixada',
    description:
      'A água baixou totalmente após a limpeza rápida feita pela equipe municipal. Via liberada nos dois sentidos.',
    streetName: 'Rua Mourato Coelho',
    neighborhood: 'Vila Madalena',
    distanceMeters: 810,
    createdAt: minsAgo(260),
    status: 'resolvido',
    authorName: 'Diego C.',
    authorInitials: 'DC',
    location: { x: 54, y: 74, lat: -23.5604, lng: -46.6908 },
    confirmations: 16,
    stillActiveVotes: 0,
    resolvedVotes: 9,
    falseAlarmVotes: 0,
  },
  {
    id: 'alt-7',
    category: 'servicos',
    subcategory: 'Rompimento de fio/cabo',
    title: 'Cabo de telefonia baixo atravessando a calçada',
    description:
      'Fio solto perto das árvores, em torno de 1,80m de altura. Sem energia elétrica aparente, mas atrapalha pedestres.',
    streetName: 'Praça Benedito Calixto',
    neighborhood: 'Pinheiros',
    distanceMeters: 1750,
    createdAt: minsAgo(95),
    status: 'ativo',
    authorName: 'Lucas P.',
    authorInitials: 'LP',
    location: { x: 78, y: 73, lat: -23.5612, lng: -46.6834 },
    confirmations: 4,
    stillActiveVotes: 2,
    resolvedVotes: 0,
    falseAlarmVotes: 0,
  },
  {
    id: 'alt-8',
    category: 'seguranca',
    subcategory: 'Furto ou arrombamento',
    title: 'Alarme disparado em comércio próximo à esquina',
    description:
      'Ronda policial passou pelo local e confirmou disparo acidental por queda de energia. Tudo tranquilo agora.',
    streetName: 'Rua Simão Álvares',
    neighborhood: 'Pinheiros',
    distanceMeters: 1420,
    createdAt: minsAgo(190),
    status: 'resolvido',
    authorName: 'Beatriz K.',
    authorInitials: 'BK',
    location: { x: 77, y: 30, lat: -23.5535, lng: -46.6852 },
    confirmations: 8,
    stillActiveVotes: 0,
    resolvedVotes: 7,
    falseAlarmVotes: 0,
  },
];

export const INITIAL_PETS: PetListing[] = [
  {
    id: 'pet-1',
    name: 'Pipoca',
    species: 'cao',
    breed: 'SRD (Vira-lata)',
    color: 'Caramelo dourado',
    status: 'perdido',
    lastSeenStreet: 'Rua Harmonia',
    distanceMeters: 190,
    lastSeenTime: 'Há 41 min',
    description:
      'Usa coleira azul-petróleo com medalhinha. É muito manso, gosta de petiscos e pode estar escondido perto de garagens.',
    photoUrl: IMAGES.petGolden,
    photoAlt: 'Pipoca, cachorro vira-lata caramelo de coleira azul-petróleo',
    ownerName: 'Juliana Mendes',
    contactPhone: '5511988112233',
    collarInfo: 'Coleira azul-petróleo com plaquinha',
    location: { x: 43, y: 40, lat: -23.5554, lng: -46.6921 },
    alertCount: 14,
  },
  {
    id: 'pet-2',
    name: 'Nina',
    species: 'gato',
    breed: 'Tricolor / Calico',
    color: 'Branca, laranja e preta',
    status: 'avistamento',
    lastSeenStreet: 'Rua Aspicuelta',
    distanceMeters: 340,
    lastSeenTime: 'Há 1 h',
    description:
      'Vista sobre um muro baixo tomando sol agora de manhã. Parecia bem cuidada, mas estava sem coleira e um pouco arisca.',
    photoUrl: IMAGES.petCalico,
    photoAlt: 'Gata tricolor sentada em muro de jardim ensolarado',
    ownerName: 'Avistada por Carla B.',
    contactPhone: '5511977445566',
    collarInfo: 'Sem coleira',
    location: { x: 63, y: 34, lat: -23.5558, lng: -46.6910 },
    alertCount: 5,
  },
  {
    id: 'pet-3',
    name: 'Bento',
    species: 'cao',
    breed: 'Dachshund',
    color: 'Preto e castanho',
    status: 'encontrado',
    lastSeenStreet: 'Rua Girassol',
    distanceMeters: 420,
    lastSeenTime: 'Há 3 h',
    description:
      'Está seguro comigo em casa após ser encontrado perto da praça. Usa peitoral preto. Procuro o tutor com foto para entrega.',
    photoUrl: IMAGES.petDachshund,
    photoAlt: 'Cachorro dachshund preto e castanho usando peitoral em gramado',
    ownerName: 'Com Thiago Oliveira',
    contactPhone: '5511966337788',
    collarInfo: 'Peitoral preto',
    location: { x: 31, y: 51, lat: -23.5575, lng: -46.6948 },
    alertCount: 9,
  },
  {
    id: 'pet-4',
    name: 'Fred',
    species: 'cao',
    breed: 'Beagle',
    color: 'Tricolor',
    status: 'perdido',
    lastSeenStreet: 'Rua Wisard',
    distanceMeters: 870,
    lastSeenTime: 'Há 2 h',
    description:
      'Escapou durante a entrega de encomenda. Usa coleira de couro marrom com pingente dourado em formato de ossinho.',
    photoUrl: IMAGES.petBeagle,
    photoAlt: 'Cachorro beagle tricolor sentado em varanda de pedra com vasos de plantas',
    ownerName: 'Eduardo e Sofia',
    contactPhone: '5511999554422',
    collarInfo: 'Couro marrom com pingente dourado',
    location: { x: 26, y: 34, lat: -23.5546, lng: -46.6970 },
    alertCount: 12,
  },
];

export const INITIAL_GROUPS: NeighborGroup[] = [
  {
    id: 'grp-1',
    name: 'Rua Harmonia & Travessas',
    streetScope: 'Raio de 400 m',
    membersCount: 148,
    lastMessage: 'Alguém viu se a Pipoca já voltou para casa?',
    lastMessageTime: 'Agora',
    unread: 2,
  },
  {
    id: 'grp-2',
    name: 'Rede Vizinha Aspicuelta',
    streetScope: 'Entre Fradique e Fidalga',
    membersCount: 94,
    lastMessage: 'Vigia do quarteirão acabou de passar na esquina.',
    lastMessageTime: '6 min',
    unread: 1,
  },
  {
    id: 'grp-3',
    name: 'Resgate de Pets · Vila Madalena',
    streetScope: 'Todo o bairro',
    membersCount: 312,
    lastMessage: 'Bento está seguro aqui comigo até acharmos o dono!',
    lastMessageTime: '1 h',
    unread: 0,
  },
  {
    id: 'grp-4',
    name: 'Condomínio Jardim das Árvores',
    streetScope: 'Moradores verificados',
    membersCount: 62,
    lastMessage: 'Portão lateral consertado pela manutenção às 10h.',
    lastMessageTime: 'Ontem',
    unread: 0,
  },
];

export const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: 'msg-1',
    groupId: 'grp-1',
    senderName: 'Marcelo T.',
    senderInitials: 'MT',
    text: 'Pessoal, acabei de publicar o alerta da Rua Aspicuelta. O vigia já foi avisado e fez ronda na esquina.',
    time: '09:42',
    relatedAlertId: 'alt-1',
  },
  {
    id: 'msg-2',
    groupId: 'grp-1',
    senderName: 'Patrícia L.',
    senderInitials: 'PL',
    text: 'Obrigada por avisar, Marcelo! A equipe da prefeitura também foi chamada para retirar o galho na Rua Girassol.',
    time: '09:46',
    relatedAlertId: 'alt-2',
  },
  {
    id: 'msg-3',
    groupId: 'grp-1',
    senderName: 'Juliana M.',
    senderInitials: 'JM',
    text: 'Alguém viu se a Pipoca já voltou ou passou sentido Rua Wisard? Ela está com coleira azul-petróleo.',
    time: '09:51',
    relatedAlertId: 'alt-3',
  },
  {
    id: 'msg-4',
    groupId: 'grp-2',
    senderName: 'Ronaldo V.',
    senderInitials: 'RV',
    text: 'Vigia do quarteirão acabou de passar na esquina. Tudo tranquilo neste momento.',
    time: '09:45',
  },
  {
    id: 'msg-5',
    groupId: 'grp-3',
    senderName: 'Thiago Oliveira',
    senderInitials: 'TO',
    text: 'Bento está seguro aqui comigo até acharmos o dono! Dei água e ele está bem calmo.',
    time: '08:55',
  },
  {
    id: 'msg-6',
    groupId: 'grp-4',
    senderName: 'Marcos Ribeiro',
    senderInitials: 'MR',
    text: 'Portão lateral consertado pela manutenção às 10h. Podem usar normalmente.',
    time: 'Ontem',
  },
];

export const EMERGENCY_CONTACTS: EmergencyContact[] = [
  {
    id: 'ct-1',
    name: 'Polícia Militar',
    role: 'Emergência policial',
    phone: '190',
    description: 'Assaltos, invasões e ocorrências imediatas',
    category: 'publico',
  },
  {
    id: 'ct-2',
    name: 'Corpo de Bombeiros',
    role: 'Resgate e incêndio',
    phone: '193',
    description: 'Incêndios, queda de árvores com risco e salvamento',
    category: 'publico',
  },
  {
    id: 'ct-3',
    name: 'Defesa Civil',
    role: 'Clima e riscos',
    phone: '199',
    description: 'Alagamentos graves, deslizamentos e árvores em risco',
    category: 'publico',
  },
  {
    id: 'ct-4',
    name: 'SAMU',
    role: 'Atendimento médico',
    phone: '192',
    description: 'Urgências e emergências de saúde na rua',
    category: 'publico',
  },
  {
    id: 'ct-5',
    name: 'Ronda Vizinhança — Seu Roberto',
    role: 'Vigia do bairro',
    phone: '(11) 98100-4420',
    description: 'Cobertura noturna nas ruas Harmonia, Aspicuelta e Girassol',
    category: 'bairro',
  },
  {
    id: 'ct-6',
    name: 'Posto Comunitário Vila Madalena',
    role: 'Apoio local',
    phone: '(11) 3031-7840',
    description: 'Encaminhamento de iluminação, poda e obras',
    category: 'bairro',
  },
];

export const FOLDER_STRUCTURE_TREE = `vizinho-app/
├── app.json                          # Config Expo (ícone, splash, permissões GPS/Push)
├── App.tsx                           # Providers: Auth, Theme, QueryClient, Toast
├── src/
│   ├── navigation/
│   │   ├── RootNavigator.tsx         # AuthGuard + Modal Stack (CreateAlert, SOS)
│   │   └── BottomTabNavigator.tsx    # Início, Pets, FAB "+", Vizinhos, Perfil
│   ├── screens/
│   │   ├── HomeMapFeedScreen.tsx     # Mapa interativo + Bottom Sheet com Feed
│   │   ├── PetsBoardScreen.tsx       # Mural de animais perdidos e encontrados
│   │   ├── NeighborsScreen.tsx       # Grupos por rua, chat rápido e contatos úteis
│   │   ├── ProfileScreen.tsx         # Raio (500m/1km/3km), privacidade e push
│   │   └── AlertDetailScreen.tsx     # Detalhes, votos comunitários e comentários
│   ├── components/
│   │   ├── VizinhoLogo.tsx           # Dois pinos formando telhado + sorriso
│   │   ├── NeighborhoodMap.tsx       # Mapbox/Google Maps + clustering + raio
│   │   ├── AlertCard.tsx             # Card 16px, status semântico e validação
│   │   ├── CreateAlertModal.tsx      # Fluxo rápido em até 3 cliques
│   │   └── SosHoldButton.tsx         # Press & hold 2s com progresso radial + haptics
│   ├── services/
│   │   ├── firebase.ts               # Auth, Firestore, Storage e Cloud Messaging
│   │   ├── geoService.ts             # Cálculo Geohash (geofire-common) e privacidade
│   │   ├── alertService.ts           # CRUD, validação e transição para "resolvido"
│   │   └── notificationService.ts    # Tópicos FCM por bairro + categoria
│   ├── hooks/
│   │   ├── useLocationRadius.ts      # GPS foreground + mascaramento de rua
│   │   └── useRealtimeAlerts.ts      # onSnapshot filtrado por geohash bounds
│   ├── theme/
│   │   └── tokens.ts                 # Paleta claro/escuro, raios, tipografia
│   └── types/
│       └── models.ts                 # Interfaces User, Alert, Pet, Group, Message
└── functions/                        # Firebase Cloud Functions (Node.js)
    └── src/
        ├── onSosCreated.ts           # Push de alta prioridade para raio + contatos
        └── onAlertValidated.ts       # Atualiza status quando votos >= 3`;

export const FIRESTORE_SCHEMA_SQL = `// Coleção: users/{userId}
{
  uid: "usr_8k2p",
  displayName: "Camila Duarte",
  neighborhood: "Vila Madalena",
  baseStreetPublic: "Rua Harmonia",          // Nunca exposto com número da casa
  privateLocation: { lat: -23.555, lng: -46.692, geohash: "6gycf0" },
  monitoringRadiusMeters: 1000,              // 500 | 1000 | 3000
  fcmTokens: ["fcm_token_device_1"],
  emergencyContacts: [
    { name: "Rafael Duarte", phone: "+5511984123310", relation: "Cônjuge" }
  ],
  notificationPrefs: {
    seguranca: true,
    sos: true,
    pets: true,
    obras: false,
    clima: true,
    servicos: true
  },
  updatedAt: Timestamp
}

// Coleção: alerts/{alertId}
{
  id: "alt_9x4m",
  category: "seguranca" | "pets" | "obras" | "clima" | "servicos",
  subcategory: "Atividade suspeita",
  isSos: false,
  title: "Dois indivíduos observando portões",
  description: "Passaram devagar de moto perto da padaria.",
  streetNamePublic: "Rua Aspicuelta",        // Somente nome da rua/raio
  approxLocation: { lat: -23.556, lng: -46.691, geohash: "6gycf1" },
  photoUrl: "https://storage.../foto.jpg",   // Opcional
  status: "ativo" | "verificacao" | "resolvido" | "falso_alarme",
  authorUid: "usr_2a1b",
  authorDisplay: "Marcelo T.",
  metrics: {
    confirmations: 7,
    stillActiveVotes: 4,
    resolvedVotes: 0,
    falseAlarmVotes: 0
  },
  petId: null,                               // Preenchido quando category == "pets"
  createdAt: Timestamp,
  expiresAt: Timestamp                       // TTL sugerido para alertas transitórios
}

// Coleção: pets/{petId}
{
  id: "pet_4j8r",
  name: "Pipoca",
  species: "cao" | "gato" | "outros",
  breed: "SRD (Vira-lata)",
  color: "Caramelo dourado",
  status: "perdido" | "encontrado" | "avistamento",
  photoUrl: "https://storage.../pipoca.jpg", // Obrigatório no cadastro
  lastSeenStreet: "Rua Harmonia",
  approxLocation: { lat: -23.555, lng: -46.692, geohash: "6gycf0" },
  collarInfo: "Coleira azul-petróleo",
  contactMode: "chat_interno" | "whatsapp",
  contactPhoneMasked: "+551198811****",
  ownerUid: "usr_5m3n",
  createdAt: Timestamp
}

// Subcoleção: alerts/{alertId}/votes/{userId}
{ type: "confirm" | "active" | "resolved" | "false", votedAt: Timestamp }`;

export const SAMPLE_UPLOAD_OPTIONS: Record<AlertCategory, { label: string; url: string }[]> = {
  seguranca: [
    { label: 'Foto da rua à tarde', url: IMAGES.alertRoadWork },
    { label: 'Via após chuva', url: IMAGES.alertTree },
  ],
  pets: [
    { label: 'Vira-lata caramelo', url: IMAGES.petGolden },
    { label: 'Gata tricolor', url: IMAGES.petCalico },
    { label: 'Dachshund preto', url: IMAGES.petDachshund },
    { label: 'Beagle tricolor', url: IMAGES.petBeagle },
  ],
  obras: [
    { label: 'Recapeamento com cones', url: IMAGES.alertRoadWork },
  ],
  clima: [
    { label: 'Galho caído na pista', url: IMAGES.alertTree },
  ],
  servicos: [
    { label: 'Manutenção na rua', url: IMAGES.alertRoadWork },
  ],
};
