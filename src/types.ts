export interface Zone {
  id: string;
  nom: string;
  quartiers?: string[];
}

export interface User {
  id: string;
  nom: string;
  role: "Terrain" | "Back-Office" | "Manager";
  zone_id: string | null;
  telephone: string;
  quartiers?: string[];
  passwordHash?: string;
}

export interface HistoryEntry {
  date: string;
  agent_nom: string;
  agent_role: "Terrain" | "Back-Office" | "Manager" | "Système";
  statut_precedent: string;
  statut_nouveau: string;
  commentaire?: string;
}

export interface Facture {
  id: string;
  numero_appel: string;
  nom_client: string;
  zone_id: string;
  agent_terrain_id: string | null;
  statut_distribution: "A Livrer" | "Distribué" | "Absent" | "Adresse Incomplète" | "Adresse Introuvable" | "Déménagement" | "Client Inconnu" | "Refus";
  date_distribution: string | null;
  commentaire_terrain: string | null;
  date_creation: string;
  statut_correction_bo: "A Traiter" | "En Cours" | "Corrigé" | "Retour Définitif";
  nouvelle_adresse_bo: string | null;
  quartier?: string;
  rue_porte?: string;
  periode_facture?: string;
  history?: HistoryEntry[];
}

export interface SummaryStats {
  total: number;
  distribuees: number;
  retours: number;
  corrigeesBO: number;
  tauxSucces: number;
}

export interface ZoneStat {
  zone_id: string;
  nom: string;
  total: number;
  distribuees: number;
  taux_succes: number;
}

export interface AgentStat {
  id: string;
  nom: string;
  zone_id: string | null;
  total: number;
  distribuees: number;
  taux_succes: number;
  non_distribuees: number;
}

export interface DailyStat {
  date: string;
  count: number;
}

export interface StatsResponse {
  summary: SummaryStats;
  motifsRepart: Record<string, number>;
  statsZones: ZoneStat[];
  statsAgents: AgentStat[];
  evolutionJournaliere: DailyStat[];
}
