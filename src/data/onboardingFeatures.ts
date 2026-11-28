export const onboardingFeatures = [
  {
    id: "collect", title: "Colecionar",
    headline: "Cada miniatura, uma descoberta.",
    description: "Capture seus carrinhos e descubra identificação, origem, raridade e valor estimado. Sua coleção organizada, peça por peça.",
    media: "scan", note: "",
  },
  {
    id: "buy", title: "Comprar",
    headline: "A próxima peça da sua coleção.",
    description: "Explore modelos anunciados, compare preços e organize seus desejos com a Senn para encontrar as miniaturas que você procura.",
    media: "collection", note: "Alertas dos seus grupos de WhatsApp estarão disponíveis após a conexão da Senn.",
  },
  {
    id: "share", title: "Compartilhar",
    headline: "Uma paixão que ganha companhia.",
    description: "Mostre suas miniaturas, descubra coleções inspiradoras e converse com quem também ama carros. Cada conquista merece ser compartilhada.",
    media: "social", note: "",
  },
] as const;

export const canStartFeatureGuide = (screen: string, onboardingComplete: boolean, fullyCompleted: boolean) => screen === "feed" && onboardingComplete && !fullyCompleted;