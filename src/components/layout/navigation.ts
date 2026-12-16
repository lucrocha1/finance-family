import {
  Activity,
  ArrowLeftRight,
  Award,
  BarChart3,
  BookOpen,
  BookText,
  Brain,
  Building2,
  Calculator,
  Car,
  CalendarClock,
  CalendarDays,
  ChefHat,
  Clapperboard,
  ClipboardCheck,
  CreditCard,
  Dumbbell,
  FileDown,
  FileText,
  Flag,
  FolderKanban,
  Gift,
  GraduationCap,
  Handshake,
  HeartPulse,
  House,
  Inbox,
  KeyRound,
  LayoutDashboard,
  LayoutGrid,
  Lightbulb,
  Library,
  LineChart,
  ListTodo,
  NotebookPen,
  Plane,
  Quote,
  Repeat,
  Scale,
  Settings,
  Shirt,
  Stethoscope,
  Sun,
  Target,
  Ticket,
  TrendingUp,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

// O mapa do Flow: todos os espaços e telas, prontos ou não.
// Desenho: docs/superpowers/specs/2026-12-16-flow-mapa-design.md.
// O menu lateral, o título do cabeçalho, as rotas "em breve", a tela Em breve e o Ctrl+K leem daqui.

export type NavStatus = "pronto" | "em-breve";

export type NavItem = {
  label: string;
  path: string;
  icon: LucideIcon;
  status: NavStatus;
  /** Fase do roteiro (docs/roteiro.md) em que a tela fica pronta. Só nas telas em breve. */
  phase?: number;
  /** O que vai ter na tela, em 1 a 3 linhas curtas. Só nas telas em breve. */
  planned?: string[];
  /** Outros nomes da tela (como o antigo), que o Ctrl+K também acha. */
  keywords?: string[];
};

export type NavSpace = {
  id: string;
  label: string;
  icon: LucideIcon;
  items: NavItem[];
};

export type NavMatch = { space: NavSpace | null; item: NavItem };

const pronto = (label: string, path: string, icon: LucideIcon, keywords?: string[]): NavItem => ({
  label,
  path,
  icon,
  status: "pronto",
  ...(keywords ? { keywords } : {}),
});

const emBreve = (
  label: string,
  path: string,
  icon: LucideIcon,
  phase: number,
  planned: string[],
  keywords?: string[],
): NavItem => ({
  label,
  path,
  icon,
  status: "em-breve",
  phase,
  planned,
  ...(keywords ? { keywords } : {}),
});

export const NAV_SPACES: NavSpace[] = [
  {
    id: "hoje",
    label: "Hoje",
    icon: Sun,
    items: [
      emBreve("Hoje", "/hoje", Sun, 1, [
        "As tarefas do dia e quanto delas já foi feito",
        "Hábitos, métricas e treinos do dia",
        "A frase do dia e o diário",
      ]),
    ],
  },
  {
    id: "inbox",
    label: "Inbox",
    icon: Inbox,
    items: [
      emBreve("Inbox", "/inbox", Inbox, 1, [
        "Qualquer coisa entra em 2 segundos: pelo atalho, pelo celular ou pelo Claude",
        "Depois vira tarefa, nota ou item de uma coleção",
      ]),
    ],
  },
  {
    id: "agenda",
    label: "Agenda",
    icon: CalendarDays,
    items: [
      emBreve("Agenda", "/agenda", CalendarDays, 6, [
        "Tarefas, contas a pagar e compromissos numa agenda só",
        "Integração com o Google Agenda",
      ]),
    ],
  },
  {
    id: "tarefas",
    label: "Tarefas & Projetos",
    icon: ListTodo,
    items: [
      emBreve("Tarefas", "/tarefas", ListTodo, 1, [
        "Tarefas em lista, quadro e calendário",
        "Recorrência (o cabeleireiro a cada 5 semanas) e checklist",
      ]),
      emBreve("Projetos", "/tarefas/projetos", FolderKanban, 1, [
        "Projetos com as suas tarefas, como um trabalho da faculdade",
      ]),
      emBreve("Áreas", "/tarefas/areas", LayoutGrid, 1, [
        "Os grandes temas da vida (Saúde, Faculdade, Casa, Finanças...), aos quais tudo pertence",
      ]),
    ],
  },
  {
    id: "conhecimento",
    label: "Conhecimento",
    icon: Brain,
    items: [
      emBreve("Notas", "/conhecimento/notas", NotebookPen, 5, [
        "Notas com texto rico, links entre elas, tags e busca",
      ]),
      emBreve("Diário", "/conhecimento/diario", BookText, 5, [
        "Uma nota por dia, ligada à tela Hoje",
      ]),
      emBreve("Livros", "/conhecimento/livros", BookOpen, 5, [
        "Quero ler, lendo e lidos",
        "Notas e frases de cada livro",
      ]),
      emBreve("Aprendizado", "/conhecimento/aprendizado", Lightbulb, 5, [
        "Tudo o que você estuda fora da faculdade: cursos e assuntos",
        "O que ficou de cada um",
      ]),
      emBreve(
        "FEA USP",
        "/conhecimento/faculdade",
        GraduationCap,
        5,
        ["Matérias do semestre, aulas e provas", "Trabalhos e entregas, ligados a Tarefas & Projetos", "Anotações de cada matéria"],
        ["Faculdade"],
      ),
      emBreve("Frases", "/conhecimento/frases", Quote, 5, [
        "Caderno de frases marcantes",
        "Uma frase do dia na tela Hoje",
      ]),
    ],
  },
  {
    id: "habitos",
    label: "Hábitos & Métricas",
    icon: Repeat,
    items: [
      emBreve("Hábitos", "/habitos", Repeat, 3, [
        "Hábitos com a sequência de dias seguidos",
      ]),
      emBreve("Métricas", "/habitos/metricas", Activity, 3, [
        "Horas de trabalho e de estudo, dieta, meditação e leitura do dia",
        "Histórico e gráficos",
      ]),
    ],
  },
  {
    id: "esportes",
    label: "Esportes",
    icon: Dumbbell,
    items: [
      emBreve("Academia", "/esportes/academia", Dumbbell, 3, [
        "Treinos e exercícios",
        "A carga de cada máquina, para ver quanto você está botando",
      ]),
      emBreve("Jiu-jitsu", "/esportes/jiu-jitsu", Award, 3, [
        "Treinos, técnicas e graduação",
      ]),
      emBreve("Corpo", "/esportes/corpo", Scale, 3, [
        "Peso e % de gordura do dia",
        "Medidas",
      ]),
      emBreve("Performance", "/esportes/performance", LineChart, 3, [
        "A evolução das cargas, do peso e da frequência de treino",
      ]),
    ],
  },
  {
    id: "financas",
    label: "Finanças",
    icon: Wallet,
    items: [
      pronto("Visão geral", "/dashboard", LayoutDashboard, ["Dashboard"]),
      pronto("Transações", "/transactions", ArrowLeftRight),
      pronto("Cartões", "/cards", CreditCard),
      pronto("Investimentos", "/investments", TrendingUp),
      pronto("Dívidas & Empréstimos", "/debts", Handshake),
      pronto("Agenda de pagamentos", "/schedule", CalendarClock),
      pronto("Metas & Orçamento", "/goals", Target),
      pronto("Relatórios", "/reports", BarChart3),
      pronto("Ferramentas", "/tools", Calculator),
      pronto("Importar CSV", "/import", FileDown),
    ],
  },
  {
    id: "colecoes",
    label: "Coleções",
    icon: Library,
    items: [
      emBreve("Filmes & Séries", "/colecoes/filmes-series", Clapperboard, 7, [
        "Quero ver, vendo e vistos",
        "Nota e comentário de cada filme e série",
      ]),
      emBreve("Wishlist", "/colecoes/wishlist", Gift, 7, [
        "O que você quer comprar: de tudo, menos carros, imóveis e investimentos",
        "\"Posso comprar?\": compara o preço com o orçamento",
      ]),
      emBreve("Guarda-roupa", "/colecoes/guarda-roupa", Shirt, 7, [
        "Roupas e acessórios que você tem",
      ]),
      emBreve("Receitas", "/colecoes/receitas", ChefHat, 7, [
        "Receitas com ingredientes e modo de fazer",
      ]),
      emBreve("Lazer", "/colecoes/lazer", Ticket, 7, [
        "Lugares, passeios e coisas para fazer",
      ]),
    ],
  },
  {
    id: "vida",
    label: "Vida",
    icon: HeartPulse,
    items: [
      emBreve("Saúde", "/vida/saude", Stethoscope, 8, [
        "Consultas, exames, medicamentos e vacinas",
      ]),
      emBreve("Casa", "/vida/casa", House, 8, [
        "Lista de mercado e manutenção da casa",
      ]),
      emBreve("Viagens", "/vida/viagens", Plane, 8, [
        "Roteiro, reservas e gastos de cada viagem",
      ]),
      emBreve("Pessoas", "/vida/pessoas", Users, 8, [
        "Aniversários, presentes e o último contato",
      ]),
      emBreve("Documentos", "/vida/documentos", FileText, 8, [
        "Documentos com vencimento e onde estão guardados",
      ]),
      emBreve("Logins", "/vida/logins", KeyRound, 8, [
        "Suas contas: o serviço, o usuário e o link de cada uma",
        "A senha fica no gerenciador (ex.: Bitwarden); aqui, só a referência",
      ]),
      emBreve("Carros", "/vida/carros", Car, 8, [
        "Os carros que você quer, com o preço da tabela FIPE",
        "A ficha técnica de cada um",
        "Comparar um carro com outro, lado a lado",
      ]),
      emBreve("Imóveis", "/vida/imoveis", Building2, 8, [
        "Os imóveis que você quer, com preço, local e tamanho",
        "Comparar um imóvel com outro, lado a lado",
      ]),
    ],
  },
  {
    id: "metas",
    label: "Metas",
    icon: Flag,
    items: [
      emBreve("Metas do ano", "/metas", Flag, 9, [
        "Metas do ano e pessoais: juntar X mil reais, chegar a X kg, levantar X kg",
        "Ligadas a projetos, hábitos, treinos e dinheiro",
      ]),
      emBreve("Revisões", "/metas/revisoes", ClipboardCheck, 9, [
        "Revisão semanal e mensal com métricas, gastos, leituras e treinos",
      ]),
    ],
  },
];

export const SETTINGS_ITEM: NavItem = pronto("Configurações", "/settings", Settings);

const allMatches = (): NavMatch[] => [
  ...NAV_SPACES.flatMap((space) => space.items.map((item) => ({ space, item }))),
  { space: null, item: SETTINGS_ITEM },
];

/** A tela de um endereço: a exata, senão a tela-mãe (/cards/:id → Cartões). Maiúscula não conta, como no React Router. */
export function findNavItem(pathname: string): NavMatch | null {
  const path = pathname.toLowerCase();
  const matches = allMatches();
  const exact = matches.find((m) => m.item.path === path);
  if (exact) return exact;
  const parents = matches
    .filter((m) => path.startsWith(`${m.item.path}/`))
    .sort((a, b) => b.item.path.length - a.item.path.length);
  return parents[0] ?? null;
}

const normalize = (text: string) =>
  text
    .normalize("NFD")
    // NFD separa a letra do acento; \p{M} tira o acento.
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();

/** Telas cujo nome (ou outro nome dela, ou o do espaço) contém o texto, sem acento e sem maiúscula. */
export function searchNavItems(query: string): NavMatch[] {
  const q = normalize(query);
  if (!q) return [];
  const rank = (m: NavMatch) => {
    const label = normalize(m.item.label);
    if (label.startsWith(q)) return 0;
    if (label.includes(q)) return 1;
    if (m.item.keywords?.some((k) => normalize(k).includes(q))) return 1;
    if (m.space && normalize(m.space.label).includes(q)) return 2;
    return -1;
  };
  return allMatches()
    .map((m) => ({ m, r: rank(m) }))
    .filter(({ r }) => r >= 0)
    .sort((a, b) => a.r - b.r)
    .map(({ m }) => m);
}

/** Todas as telas em breve, na ordem do mapa. */
export function emBreveItems(): NavItem[] {
  return NAV_SPACES.flatMap((space) => space.items.filter((item) => item.status === "em-breve"));
}

/** Para onde vai o clique no espaço com o menu recolhido: a primeira tela pronta, senão a primeira. */
export function spaceEntryPath(space: NavSpace): string {
  return (space.items.find((item) => item.status === "pronto") ?? space.items[0]).path;
}
