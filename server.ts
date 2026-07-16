import 'dotenv/config';
import { initializeApp } from "firebase/app";
import { getFirestore, collection, getDocs, doc, setDoc, deleteDoc, writeBatch } from "firebase/firestore";

import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

declare global {
  namespace Express {
    interface Request {
      user?: any;
    }
  }
}


const JWT_SECRET = process.env.JWT_SECRET || "default_super_secret_key";
const DEFAULT_PASSWORD_HASH = "$2b$10$85aCiyct10Reyh2ZwmjFzuZRS6wotRFx9J/QPVTE7MjjCkjmevZQC";

const PORT = 3000;
const DB_FILE = path.join(process.cwd(), "db.json");

// Types pour la base de données
interface Zone {
  id: string;
  nom: string;
  quartiers?: string[];
}

interface User {
  id: string;
  nom: string;
  role: "Terrain" | "Back-Office" | "Manager";
  zone_id: string | null;
  telephone: string;
  quartiers?: string[];
  passwordHash?: string;
}

interface HistoryEntry {
  date: string;
  agent_nom: string;
  agent_role: "Terrain" | "Back-Office" | "Manager" | "Système";
  statut_precedent: string;
  statut_nouveau: string;
  commentaire?: string;
}

interface Facture {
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

interface Database {
  zones: Zone[];
  users: User[];
  factures: Facture[];
}

// Données initiales pour le MVP (Mock Data)
const INITIAL_ZONES: Zone[] = [
  { id: "z1", nom: "Zone 1 (Korofina, Djélibougou)" },
  { id: "z2", nom: "Zone 2 (Hippodrome, Bagadadji)" },
  { id: "z3", nom: "Zone 3 (Badalabougou, Centre)" },
  { id: "z4", nom: "Zone 4 (Hamdallaye, ACI 2000, Lafiabougou)" },
  { id: "z5", nom: "Zone 5 (Baco-Djicoroni, Daoudabougou)" },
  { id: "z6", nom: "Zone 6 (Niamakoro, Yirimadio)" },
  { id: "z7", nom: "Zone 7 (Sébénikoro, Kabala)" },
];

const INITIAL_USERS: User[] = [
  // 17 Agents Terrain répartis sur les 7 zones
  { id: "u1", nom: "Moussa Keita", role: "Terrain", zone_id: "z1", telephone: "m.keita" },
  { id: "u2", nom: "Amadou Diarra", role: "Terrain", zone_id: "z1", telephone: "a.diarra" },
  { id: "u3", nom: "Fatoumata Traoré", role: "Terrain", zone_id: "z2", telephone: "f.traore" },
  { id: "u4", nom: "Ousmane Coulibaly", role: "Terrain", zone_id: "z2", telephone: "o.coulibaly" },
  { id: "u5", nom: "Mariam Diallo", role: "Terrain", zone_id: "z3", telephone: "m.diallo" },
  { id: "u6", nom: "Adama Koné", role: "Terrain", zone_id: "z3", telephone: "a.kone" },
  { id: "u7", nom: "Bakary Touré", role: "Terrain", zone_id: "z4", telephone: "b.toure" },
  { id: "u8", nom: "Awa Sidibé", role: "Terrain", zone_id: "z4", telephone: "a.sidibe" },
  { id: "u9", nom: "Seydou Sangaré", role: "Terrain", zone_id: "z5", telephone: "s.sangare" },
  { id: "u10", nom: "Sékou Dembélé", role: "Terrain", zone_id: "z5", telephone: "s.dembele" },
  { id: "u11", nom: "Oumou Maïga", role: "Terrain", zone_id: "z6", telephone: "o.maiga" },
  { id: "u12", nom: "Boubacar Cissé", role: "Terrain", zone_id: "z6", telephone: "b.cisse" },
  { id: "u13", nom: "Néné Sow", role: "Terrain", zone_id: "z7", telephone: "n.sow" },
  { id: "u14", nom: "Samba Diakité", role: "Terrain", zone_id: "z7", telephone: "s.diakite" },
  { id: "u15", nom: "Salif Keita", role: "Terrain", zone_id: "z4", telephone: "salif.k" },
  { id: "u16", nom: "Kadiatou Coulibaly", role: "Terrain", zone_id: "z5", telephone: "k.coulibaly" },
  { id: "u17", nom: "Abdoulaye Guindo", role: "Terrain", zone_id: "z6", telephone: "a.guindo" },

  // 4 Agents Back-Office
  { id: "bo1", nom: "Aminata Diallo", role: "Back-Office", zone_id: null, telephone: "ami.diallo" },
  { id: "bo2", nom: "Cheick Traoré", role: "Back-Office", zone_id: null, telephone: "c.traore" },
  { id: "bo3", nom: "Rokiatou Diarra", role: "Back-Office", zone_id: null, telephone: "r.diarra" },
  { id: "bo4", nom: "Lamine Koné", role: "Back-Office", zone_id: null, telephone: "l.kone" },

];

// Génération de 50 factures fictives avec une répartition réaliste
const CLIENT_NAMES = [
  "Abdoulaye Touré", "Fatoumata Soucko", "Mamadou Bagayoko", "Mariam Cissé", "Ousmane Niang",
  "Aïssata Sissoko", "Ibrahim Maïga", "Kadidia Sangaré", "Cheick Tidiane", "Fanta Dembélé",
  "Seydou Goïta", "Ramata Diakité", "Boubacar Danté", "Safiatou Barry", "Sékou Koïta",
  "Adama Camara", "N'Faly Kouyaté", "Rokiatou Sidibé", "Alassane Outtara", "Oumou Sylla",
  "Moussa Tolo", "Kadiatou N'Diaye", "Oumar Mariko", "Djénébou Diallo", "Souleymane Konaté",
  "Saliou Bah", "Aminata Togola", "Modibo Keita", "Habibatou Gakou", "Amadou Tall",
  "Zeinabou Sacko", "Lamine Doumbia", "Tenin Sanogo", "Drissa Coulibaly", "Binta Sissoko",
  "Hamidou Maïga", "Assitan Diarra", "Yacouba Traoré", "Fousseyni Koné", "Adiaratou Sow",
  "Youssouf Sidibé", "Hawa Diakité", "Issa Diallo", "Korotoumou Camara", "Aboubacar Cissé",
  "Salimata Touré", "Karim Dembélé", "Chata Keita", "Ousmane Sangaré", "Fatoumata B. Diallo"
];

const BAMAKO_ADDRESSES = [
  "Badalabougou, près de l'Ambassade d'Allemagne",
  "Sébénikoro, Cité CAN, Villa 42",
  "Korofina Nord, Rue 110, Porte 24",
  "Hamdallaye ACI 2000, Rue du Commerce, Immeuble Malitel",
  "Niamakoro, non loin du marché",
  "Kalaban Coura, Rue 300, face à la pharmacie",
  "Hippodrome, Avenue Al-Quds, face pâtisserie",
  "Sogoniko, près de la gare routière",
  "Magnambougou, près du goudron principal",
  "Daoudabougou, Rue 14",
  "Djélibougou, près du lycée public",
  "Baco-Djicoroni ACI, Rue de l'école internationale",
  "Lafiabougou, Bougouni Rue 28",
  "Missira, non loin de la mosquée",
  "Sangarébougou, face école privée",
  "N'Tomikorobougou, à côté de l'ORTM",
  "Quinzambougou, Rue de Bamako",
  "Sotuba, Cité du Niger II, Lot 10",
  "Sikasso-Coura, près du pont",
  "Sarébougou, Secteur 4",
];

const STATUTS_DISTRIBUTION = [
  "Distribué", "Distribué", "Distribué", "Distribué", "Distribué", // Forte proportion de distribués
  "A Livrer", "A Livrer", "A Livrer",
  "Absent", "Adresse Incomplète", "Adresse Introuvable", "Déménagement", "Client Inconnu", "Refus"
];

function generateMockInvoices(): Facture[] {
  const factures: Facture[] = [];
  const now = new Date();

  for (let i = 1; i <= 50; i++) {
    // Sélection d'une zone aléatoire
    const zoneIndex = Math.floor(Math.random() * INITIAL_ZONES.length);
    const zone = INITIAL_ZONES[zoneIndex];

    // Trouver les agents terrain pour cette zone
    const zoneAgents = INITIAL_USERS.filter(u => u.role === "Terrain" && u.zone_id === zone.id);
    const agent = zoneAgents.length > 0 ? zoneAgents[Math.floor(Math.random() * zoneAgents.length)] : null;

    // Déterminer le statut
    // Les 20 premières factures sont garanties distribuées pour avoir des données
    let statut: Facture["statut_distribution"] = "A Livrer";
    if (i <= 25) {
      statut = "Distribué";
    } else {
      const idx = Math.floor(Math.random() * STATUTS_DISTRIBUTION.length);
      statut = STATUTS_DISTRIBUTION[idx] as Facture["statut_distribution"];
    }

    // Commentaire terrain et statut correction BO
    let commentaire: string | null = null;
    let statutCorrection: Facture["statut_correction_bo"] = "A Traiter";
    let nouvelleAdresse: string | null = null;
    let dateDist: string | null = null;

    if (statut === "Distribué") {
      statutCorrection = "Corrigé"; // Déjà fait
      // Date de distribution aléatoire dans les 6 derniers jours
      const daysAgo = Math.floor(Math.random() * 6);
      const distDate = new Date();
      distDate.setDate(now.getDate() - daysAgo);
      dateDist = distDate.toISOString();
    } else if (statut !== "A Livrer") {
      statutCorrection = Math.random() > 0.5 ? "En Cours" : "A Traiter";
      if (statut === "Absent") {
        commentaire = "Client appelé, injoignable après 3 tentatives.";
      } else if (statut === "Adresse Incomplète") {
        commentaire = "Numéro de porte manquant dans la rue.";
        if (Math.random() > 0.6) {
          statutCorrection = "Corrigé";
          nouvelleAdresse = "Hamdallaye ACI 2000, Rue 412, Porte 15 (Précisé par téléphone)";
        }
      } else if (statut === "Adresse Introuvable") {
        commentaire = "Aucune indication, personne ne connaît le client dans la rue.";
      } else if (statut === "Déménagement") {
        commentaire = "Les nouveaux voisins indiquent que le client est parti à Kati.";
        statutCorrection = "Retour Définitif";
      } else if (statut === "Client Inconnu") {
        commentaire = "Erreur de nom apparente sur la facture.";
        statutCorrection = "Retour Définitif";
      } else if (statut === "Refus") {
        commentaire = "Le client refuse de réceptionner la facture sans explications.";
        statutCorrection = "Retour Définitif";
      }
    }

    const match = zone.nom.match(/\(([^)]+)\)/);
    const quartiers = match ? match[1].split(",").map(q => q.trim()) : [];
    const quartierVal = quartiers.length > 0 ? quartiers[Math.floor(Math.random() * quartiers.length)] : "Badalabougou";
    const rueVal = `Rue ${100 + Math.floor(Math.random() * 899)}`;
    const porteVal = `Porte ${1 + Math.floor(Math.random() * 99)}`;

    const creationDate = new Date(now.getTime() - 7 * 24 * 3600 * 1000).toISOString();
    const historyEntries: HistoryEntry[] = [
      {
        date: creationDate,
        agent_nom: "Système",
        agent_role: "Système",
        statut_precedent: "Néant (Création)",
        statut_nouveau: "A Livrer",
        commentaire: "Facture importée dans la base de données de distribution."
      }
    ];

    if (statut === "Distribué") {
      historyEntries.push({
        date: dateDist || new Date().toISOString(),
        agent_nom: agent ? agent.nom : "Agent Terrain",
        agent_role: "Terrain",
        statut_precedent: "A Livrer",
        statut_nouveau: "Distribué",
        commentaire: "Facture remise avec succès en main propre au client."
      });
    } else if (statut !== "A Livrer") {
      const actionDate = new Date();
      actionDate.setDate(now.getDate() - 3);
      const actionDateStr = actionDate.toISOString();

      historyEntries.push({
        date: actionDateStr,
        agent_nom: agent ? agent.nom : "Agent Terrain",
        agent_role: "Terrain",
        statut_precedent: "A Livrer",
        statut_nouveau: statut,
        commentaire: commentaire || "Tentative de livraison échouée."
      });

      if (statutCorrection === "En Cours") {
        const boDate = new Date();
        boDate.setDate(now.getDate() - 2);
        historyEntries.push({
          date: boDate.toISOString(),
          agent_nom: "Aminata Diallo",
          agent_role: "Back-Office",
          statut_precedent: "A Traiter",
          statut_nouveau: "En Cours",
          commentaire: "Dossier ouvert en traitement BO. Recherche d'informations en cours."
        });
      } else if (statutCorrection === "Corrigé") {
        const boDate = new Date();
        boDate.setDate(now.getDate() - 1);
        historyEntries.push({
          date: boDate.toISOString(),
          agent_nom: "Cheick Traoré",
          agent_role: "Back-Office",
          statut_precedent: "A Traiter",
          statut_nouveau: "Corrigé",
          commentaire: `Adresse corrigée : ${nouvelleAdresse || "Nouvelles indications géographiques ajoutées."}`
        });

        historyEntries.push({
          date: boDate.toISOString(),
          agent_nom: "Cheick Traoré",
          agent_role: "Back-Office",
          statut_precedent: statut,
          statut_nouveau: "A Livrer",
          commentaire: "Remise en distribution suite à la correction d'adresse."
        });
      } else if (statutCorrection === "Retour Définitif") {
        const boDate = new Date();
        boDate.setDate(now.getDate() - 1);
        historyEntries.push({
          date: boDate.toISOString(),
          agent_nom: "Rokiatou Diarra",
          agent_role: "Back-Office",
          statut_precedent: "A Traiter",
          statut_nouveau: "Retour Définitif",
          commentaire: "Clôture définitive du dossier de distribution sans succès possible."
        });
      }
    }

    factures.push({
      id: `FAC-2026-${String(i).padStart(4, "0")}`,
      numero_appel: `+223 ${70000000 + Math.floor(Math.random() * 20000000)}`,
      nom_client: CLIENT_NAMES[i - 1] || `Client ${i}`,
      zone_id: zone.id,
      agent_terrain_id: agent ? agent.id : null,
      statut_distribution: statut,
      date_distribution: dateDist,
      commentaire_terrain: commentaire,
      date_creation: creationDate,
      statut_correction_bo: statutCorrection,
      nouvelle_adresse_bo: nouvelleAdresse,
      quartier: quartierVal,
      rue_porte: `${rueVal}, ${porteVal}`,
      periode_facture: "Juin 2026",
      history: historyEntries
    });
  }

  return factures;
}

// Fonction utilitaire pour lire / écrire la BD

const firebaseConfig = {
  apiKey: process.env.VITE_FIREBASE_API_KEY,
  authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.VITE_FIREBASE_PROJECT_ID
};

if (!firebaseConfig.projectId) {
  console.error("FATAL ERROR: Firebase environment variables are missing.");
  console.error("If you are deploying to Cloud Run, you MUST add VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, and VITE_FIREBASE_PROJECT_ID in the Cloud Run service settings (Variables & Secrets tab).");
  process.exit(1);
}

const firebaseApp = initializeApp(firebaseConfig);
const firestore = getFirestore(firebaseApp);

let cachedDb: Database | null = null;

async function loadDatabase(): Promise<Database> {
  const [usersSnap, zonesSnap, facturesSnap] = await Promise.all([
    getDocs(collection(firestore, "users")),
    getDocs(collection(firestore, "zones")),
    getDocs(collection(firestore, "factures"))
  ]);

  let db: Database;
  if (usersSnap.empty && zonesSnap.empty && facturesSnap.empty) {
    try {
      if (fs.existsSync(DB_FILE)) {
        const data = await fs.promises.readFile(DB_FILE, "utf-8");
        db = JSON.parse(data);
        db.users.forEach(u => {
          if (!u.passwordHash) u.passwordHash = DEFAULT_PASSWORD_HASH;
        });
        db.zones.forEach(z => {
          if (!z.quartiers) {
            const match = z.nom.match(/\(([^)]+)\)/);
            z.quartiers = match ? match[1].split(",").map(q => q.trim()) : [];
          }
        });
        
        await saveDatabase(db, true); // initial migration
      } else {
        db = { users: [], zones: [], factures: [] };
      }
    } catch(e) {
      db = { users: [], zones: [], factures: [] };
    }
  } else {
    db = {
      users: usersSnap.docs.map(d => d.data() as User),
      zones: zonesSnap.docs.map(d => d.data() as Zone),
      factures: facturesSnap.docs.map(d => d.data() as Facture)
    };
  }

  cachedDb = JSON.parse(JSON.stringify(db));
  return db;
}

async function saveDatabase(db: Database, forceAll = false): Promise<void> {
  const batch = writeBatch(firestore);
  let opCount = 0;

  const processCollection = (colName: string, oldArr: any[], newArr: any[]) => {
    const oldMap = new Map(oldArr.map(i => [i.id, i]));
    const newMap = new Map(newArr.map(i => [i.id, i]));

    for (const [id, newItem] of newMap.entries()) {
      const oldItem = oldMap.get(id);
      if (forceAll || !oldItem || JSON.stringify(oldItem) !== JSON.stringify(newItem)) {
        batch.set(doc(firestore, colName, id), newItem);
        opCount++;
      }
    }
    if (!forceAll) {
      for (const id of oldMap.keys()) {
        if (!newMap.has(id)) {
          batch.delete(doc(firestore, colName, id));
          opCount++;
        }
      }
    }
  };

  processCollection("users", cachedDb ? cachedDb.users : [], db.users);
  processCollection("zones", cachedDb ? cachedDb.zones : [], db.zones);
  processCollection("factures", cachedDb ? cachedDb.factures : [], db.factures);

  if (opCount > 0) {
    // Note: Firestore has a 500 max writes per batch. 
    // Since this is MVP, we assume batches will be small (most updates are 1 doc).
    // The initial migration might be larger but 500 is quite a bit.
    await batch.commit();
  }
  cachedDb = JSON.parse(JSON.stringify(db));
}


async function startServer() {
  const app = express();
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// Middleware d'authentification
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (!token) return res.status(401).json({ error: "Non autorisé" });
  
  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: "Token invalide" });
    req.user = user;
    next();
  });
};


app.use('/api', (req, res, next) => {
  if (req.path === '/auth/login' || req.path === '/auth/check-admin' || req.path === '/auth/setup-admin') return next();
  authenticateToken(req, res, next);
});


// API : Check if Admin Exists
app.get("/api/auth/check-admin", async (req, res) => {
  const db = await loadDatabase();
  const hasAdmin = db.users.some(u => u.role === "Manager");
  res.json({ hasAdmin });
});

// API : Setup Admin
app.post("/api/auth/setup-admin", async (req, res) => {
  const { nom, telephone, password } = req.body;
  const db = await loadDatabase();
  
  if (db.users.some(u => u.role === "Manager")) {
    return res.status(403).json({ error: "Un administrateur existe déjà" });
  }

  if (!nom || !telephone || !password) {
    return res.status(400).json({ error: "Tous les champs sont requis" });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const newAdmin = {
    id: "m" + Date.now(),
    nom,
    telephone,
    role: "Manager",
    zone_id: null,
    passwordHash
  };
  
  db.users.push(newAdmin);
  await saveDatabase(db);
  
  const token = jwt.sign({ id: newAdmin.id, role: newAdmin.role, nom: newAdmin.nom }, JWT_SECRET, { expiresIn: "24h" });
  const { passwordHash: _, ...userWithoutPassword } = newAdmin;
  
  res.json({ token, user: userWithoutPassword });
});

// API : Login
app.post("/api/auth/login", async (req, res) => {
  const { telephone, password } = req.body;
  if (!telephone || !password) {
    return res.status(400).json({ error: "Téléphone et mot de passe requis" });
  }
  
  const db = await loadDatabase();
  const user = db.users.find(u => u.telephone === telephone);
  
  if (!user || !user.passwordHash) {
    return res.status(401).json({ error: "Identifiants incorrects" });
  }
  
  const validPassword = await bcrypt.compare(password, user.passwordHash);
  if (!validPassword) {
    return res.status(401).json({ error: "Identifiants incorrects" });
  }
  
  const token = jwt.sign({ id: user.id, role: user.role, nom: user.nom }, JWT_SECRET, { expiresIn: "24h" });
  const { passwordHash, ...userWithoutPassword } = user;
  
  res.json({ token, user: userWithoutPassword });
});

// API : Update Password
app.post("/api/auth/update-password", authenticateToken, async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: "Tous les champs sont requis" });
  }
  
  const db = await loadDatabase();
  const userIndex = db.users.findIndex(u => u.id === req.user.id);
  if (userIndex === -1) return res.status(404).json({ error: "Utilisateur non trouvé" });
  
  const validPassword = await bcrypt.compare(currentPassword, db.users[userIndex].passwordHash);
  if (!validPassword) {
    return res.status(401).json({ error: "Mot de passe actuel incorrect" });
  }
  
  db.users[userIndex].passwordHash = await bcrypt.hash(newPassword, 10);
  await saveDatabase(db);
  
  res.json({ success: true, message: "Mot de passe mis à jour avec succès" });
});

// API : Get Current User
app.get("/api/auth/me", authenticateToken, async (req, res) => {
  const db = await loadDatabase();
  const user = db.users.find(u => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: "Utilisateur non trouvé" });
  
  const { passwordHash, ...userWithoutPassword } = user;
  res.json(userWithoutPassword);
});

  // S'assurer que la BD est initialisée
  await loadDatabase();

  // API : Obtenir la liste des utilisateurs (pour simuler la connexion)
  app.get("/api/users", async (req, res) => {
    const db = await loadDatabase();
    res.json(db.users);
  });

  // API : Obtenir les zones
  app.get("/api/zones", async (req, res) => {
    const db = await loadDatabase();
    res.json(db.zones);
  });

  // API : Obtenir toutes les factures
  app.get("/api/invoices", async (req, res) => {
    const db = await loadDatabase();
    let factures = db.factures;
    const periode = req.query.periode;
    if (periode && periode !== "all") {
      factures = factures.filter(f => f.periode_facture === periode);
    }
    res.json(factures);
  });

  // API : Créer une facture de test
  app.post("/api/invoices/create", async (req, res) => {
    const { nom_client, numero_appel, zone_id, agent_terrain_id, quartier, rue_porte, periode_facture, agent_nom, agent_role } = req.body;
    if (!nom_client || !zone_id) {
      return res.status(400).json({ error: "Champs requis manquants" });
    }

    const db = await loadDatabase();
    const id = `FAC-2026-${String(db.factures.length + 1).padStart(4, "0")}`;
    const now = new Date();

    const newInvoice: Facture = {
      id,
      numero_appel: numero_appel || "+223 00 00 00 00",
      nom_client,
      zone_id,
      agent_terrain_id: agent_terrain_id || null,
      statut_distribution: "A Livrer",
      date_distribution: null,
      commentaire_terrain: null,
      date_creation: now.toISOString(),
      statut_correction_bo: "A Traiter",
      nouvelle_adresse_bo: null,
      quartier: quartier || "",
      rue_porte: rue_porte || "",
      periode_facture: periode_facture || "",
      history: [
        {
          date: now.toISOString(),
          agent_nom: agent_nom || "Système",
          agent_role: agent_role || "Système",
          statut_precedent: "Néant (Création)",
          statut_nouveau: "A Livrer",
          commentaire: "Création manuelle de la facture dans le système."
        }
      ]
    };

    db.factures.push(newInvoice);
    await saveDatabase(db);
    res.json(newInvoice);
  });

  // API : Créer des factures en masse (Excel Import)
  app.post("/api/invoices/bulk-create", async (req, res) => {
    const { factures, agent_nom, agent_role } = req.body;
    if (!Array.isArray(factures) || factures.length === 0) {
      return res.status(400).json({ error: "Aucune facture fournie" });
    }

    const db = await loadDatabase();
    const now = new Date();
    
    let currentIdCounter = db.factures.length + 1;

    const newInvoices: Facture[] = factures.map((fac: any) => {
      const id = `FAC-2026-${String(currentIdCounter++).padStart(4, "0")}`;
      return {
        id,
        numero_appel: fac.numero_appel || "+223 00 00 00 00",
        nom_client: fac.nom_client || "Client Inconnu",
        zone_id: fac.zone_id || "z1", // default to zone 1 if not found
        agent_terrain_id: fac.agent_terrain_id || null,
        statut_distribution: "A Livrer",
        date_distribution: null,
        commentaire_terrain: null,
        date_creation: now.toISOString(),
        statut_correction_bo: "A Traiter",
        nouvelle_adresse_bo: null,
        quartier: fac.quartier || "",
        rue_porte: fac.rue_porte || "",
        periode_facture: fac.periode_facture || "",
        history: [
          {
            date: now.toISOString(),
            agent_nom: agent_nom || "Système",
            agent_role: agent_role || "Système",
            statut_precedent: "Néant (Création)",
            statut_nouveau: "A Livrer",
            commentaire: "Création en masse (Import Excel)."
          }
        ]
      };
    });

    db.factures.push(...newInvoices);
    await saveDatabase(db);
    res.json({ success: true, count: newInvoices.length });
  });

  // API : Mettre à jour la distribution (Terrain)
  app.post("/api/invoices/update", async (req, res) => {
    const { id, statut_distribution, commentaire_terrain, agent_nom, agent_role } = req.body;
    if (!id || !statut_distribution) {
      return res.status(400).json({ error: "ID et statut requis" });
    }

    const db = await loadDatabase();
    const invoice = db.factures.find(f => f.id === id);

    if (!invoice) {
      return res.status(404).json({ error: "Facture non trouvée" });
    }

    const prevStatus = invoice.statut_distribution;

    invoice.statut_distribution = statut_distribution;
    invoice.commentaire_terrain = commentaire_terrain || null;

    if (statut_distribution === "Distribué") {
      invoice.date_distribution = new Date().toISOString();
      invoice.statut_correction_bo = "Corrigé"; // Automatiquement archivé/corrigé
    } else {
      invoice.date_distribution = null;
      invoice.statut_correction_bo = "A Traiter"; // Doit passer par le BO
    }

    if (!invoice.history) {
      invoice.history = [];
    }

    invoice.history.push({
      date: new Date().toISOString(),
      agent_nom: agent_nom || "Agent Terrain",
      agent_role: agent_role || "Terrain",
      statut_precedent: prevStatus,
      statut_nouveau: statut_distribution,
      commentaire: commentaire_terrain || (statut_distribution === "Distribué" ? "Facture livrée avec succès." : "Modification de statut par l'agent.")
    });

    await saveDatabase(db);
    res.json(invoice);
  });

  // API : Corriger une facture (Back-Office)
  app.post("/api/invoices/correct", async (req, res) => {
    const { id, statut_correction_bo, nouvelle_adresse_bo, reassigner_zone_id, agent_nom, agent_role } = req.body;
    if (!id || !statut_correction_bo) {
      return res.status(400).json({ error: "ID et statut correction requis" });
    }

    const db = await loadDatabase();
    const invoice = db.factures.find(f => f.id === id);

    if (!invoice) {
      return res.status(404).json({ error: "Facture non trouvée" });
    }

    const prevStatus = invoice.statut_distribution;
    const prevCorrection = invoice.statut_correction_bo;

    invoice.statut_correction_bo = statut_correction_bo;
    if (nouvelle_adresse_bo) {
      invoice.nouvelle_adresse_bo = nouvelle_adresse_bo;
    }

    let actionCommentaire = `Correction BO enregistrée en statut : ${statut_correction_bo}.`;

    if (statut_correction_bo === "Corrigé") {
      // Si corrigée, on la remet en distribution 'A Livrer'
      invoice.statut_distribution = "A Livrer";
      invoice.commentaire_terrain = `[Corrigé par BO] Nouvelle adresse saisie.`;
      if (reassigner_zone_id) {
        invoice.zone_id = reassigner_zone_id;
        // Trouver un agent de cette nouvelle zone pour réassigner
        const zoneAgents = db.users.filter(u => u.role === "Terrain" && u.zone_id === reassigner_zone_id);
        if (zoneAgents.length > 0) {
          invoice.agent_terrain_id = zoneAgents[Math.floor(Math.random() * zoneAgents.length)].id;
        }
      }
      actionCommentaire = `Correction d'adresse validée par le BO : ${nouvelle_adresse_bo || ""}. Facture remise en distribution.`;
    } else if (statut_correction_bo === "Retour Définitif") {
      // Clôturé définitivement en non-distribué
      invoice.statut_distribution = invoice.statut_distribution === "A Livrer" ? "Refus" : invoice.statut_distribution;
      actionCommentaire = "Dossier clôturé définitivement en Retour Définitif par le BO.";
    }

    if (!invoice.history) {
      invoice.history = [];
    }

    invoice.history.push({
      date: new Date().toISOString(),
      agent_nom: agent_nom || "Agent BO",
      agent_role: agent_role || "Back-Office",
      statut_precedent: `${prevStatus} (BO: ${prevCorrection})`,
      statut_nouveau: `${invoice.statut_distribution} (BO: ${statut_correction_bo})`,
      commentaire: actionCommentaire
    });

    await saveDatabase(db);
    res.json(invoice);
  });

  // API : Créer un nouvel Agent Terrain
  app.post("/api/users/create", async (req, res) => {
    const { nom, telephone, zone_id, quartiers } = req.body;
    if (!nom || !telephone) {
      return res.status(400).json({ error: "Nom et Téléphone requis" });
    }

    const db = await loadDatabase();
    const newId = `u-${Date.now()}`;
    const newUser: User = {
      id: newId,
      nom,
      telephone,
      role: "Terrain",
      zone_id: zone_id || null,
      quartiers: Array.isArray(quartiers) ? quartiers : [],
      passwordHash: DEFAULT_PASSWORD_HASH
    };

    db.users.push(newUser);
    await saveDatabase(db);
    res.json(newUser);
  });

  // API : Supprimer un Agent
  app.delete("/api/users/:id", async (req, res) => {
    const { id } = req.params;
    const db = await loadDatabase();
    const userIndex = db.users.findIndex(u => u.id === id);
    if (userIndex === -1) {
      return res.status(404).json({ error: "Agent non trouvé" });
    }

    // Retirer l'agent des factures assignées (remettre à null)
    db.factures.forEach(f => {
      if (f.agent_terrain_id === id) {
        f.agent_terrain_id = null;
      }
    });

    db.users.splice(userIndex, 1);
    await saveDatabase(db);
    res.json({ success: true, message: "Agent supprimé avec succès !" });
  });

  // API : Modifier un Agent
  app.put("/api/users/:id", async (req, res) => {
    const { id } = req.params;
    const { nom, telephone, zone_id, quartiers } = req.body;
    
    if (!nom || !telephone) {
      return res.status(400).json({ error: "Nom et téléphone requis" });
    }

    const db = await loadDatabase();
    const userIndex = db.users.findIndex(u => u.id === id);
    if (userIndex === -1) {
      return res.status(404).json({ error: "Agent non trouvé" });
    }

    db.users[userIndex].nom = nom;
    db.users[userIndex].telephone = telephone;
    if (zone_id !== undefined) {
      db.users[userIndex].zone_id = zone_id;
    }
    if (quartiers !== undefined && Array.isArray(quartiers)) {
      db.users[userIndex].quartiers = quartiers;
    }
    
    await saveDatabase(db);
    res.json(db.users[userIndex]);
  });

  // API : Assigner une Zone à un Agent
  app.post("/api/users/update-zone", async (req, res) => {
    const { user_id, zone_id } = req.body;
    if (!user_id) {
      return res.status(400).json({ error: "ID de l'agent requis" });
    }

    const db = await loadDatabase();
    const user = db.users.find(u => u.id === user_id);
    if (!user) {
      return res.status(404).json({ error: "Agent non trouvé" });
    }

    user.zone_id = zone_id || null;
    user.quartiers = [];
    await saveDatabase(db);
    res.json(user);
  });

  // API : Créer une nouvelle Zone
  app.post("/api/zones/create", async (req, res) => {
    const { nom, quartiers } = req.body;
    if (!nom) {
      return res.status(400).json({ error: "Nom de la zone requis" });
    }

    const db = await loadDatabase();
    const id = `z-${Date.now()}`;
    const quartiersArray: string[] = Array.isArray(quartiers) ? quartiers.map(q => q.trim()).filter(Boolean) : [];
    
    // Reformater le nom pour conserver le format original "Nom Zone (Quartier 1, Quartier 2)"
    const formattedNom = quartiersArray.length > 0 ? `${nom} (${quartiersArray.join(", ")})` : nom;

    const newZone: Zone = {
      id,
      nom: formattedNom,
      quartiers: quartiersArray
    };

    db.zones.push(newZone);
    await saveDatabase(db);
    res.json(newZone);
  });

  // API : Mettre à jour une Zone (Nom, Quartiers)
  app.post("/api/zones/update", async (req, res) => {
    const { id, nom, quartiers } = req.body;
    if (!id) {
      return res.status(400).json({ error: "ID de la zone requis" });
    }

    const db = await loadDatabase();
    const zone = db.zones.find(z => z.id === id);
    if (!zone) {
      return res.status(404).json({ error: "Zone non trouvée" });
    }

    const quartiersArray: string[] = Array.isArray(quartiers) ? quartiers.map(q => q.trim()).filter(Boolean) : (zone.quartiers || []);
    const cleanNom = nom || zone.nom.split(" (")[0];

    zone.nom = quartiersArray.length > 0 ? `${cleanNom} (${quartiersArray.join(", ")})` : cleanNom;
    zone.quartiers = quartiersArray;

    await saveDatabase(db);
    res.json(zone);
  });

  // API : Supprimer une Zone
  app.delete("/api/zones/:id", async (req, res) => {
    const { id } = req.params;
    const db = await loadDatabase();
    const zoneIndex = db.zones.findIndex(z => z.id === id);
    if (zoneIndex === -1) {
      return res.status(404).json({ error: "Zone non trouvée" });
    }

    // Désassigner les agents associés à cette zone
    db.users.forEach(u => {
      if (u.zone_id === id) {
        u.zone_id = null;
      }
    });

    // Désassigner les factures associées à cette zone
    db.factures.forEach(f => {
      if (f.zone_id === id) {
        f.zone_id = "";
        f.agent_terrain_id = null;
      }
    });

    db.zones.splice(zoneIndex, 1);
    await saveDatabase(db);
    res.json({ success: true, message: "Zone supprimée avec succès !" });
  });

  // API : Réinitialiser la base de données
  app.post("/api/reset", async (req, res) => {
    const db: Database = {
      zones: INITIAL_ZONES,
      users: INITIAL_USERS,
      factures: generateMockInvoices()
    };
    await saveDatabase(db);
    res.json({ message: "Base de données réinitialisée avec succès !" });
  });

  // API : Obtenir les statistiques consolidées
  app.get("/api/stats", async (req, res) => {
    const db = await loadDatabase();
    let factures = db.factures;
    const periode = req.query.periode;
    if (periode && periode !== "all") {
      factures = factures.filter(f => f.periode_facture === periode);
    }

    const total = factures.length;
    const distribuees = factures.filter(f => f.statut_distribution === "Distribué").length;
    const retours = factures.filter(f => f.statut_distribution !== "Distribué" && f.statut_distribution !== "A Livrer").length;
    const corrigeesBO = factures.filter(f => f.statut_correction_bo === "Corrigé" && f.nouvelle_adresse_bo !== null).length;

    // Taux de succès
    const tauxSucces = total > 0 ? (distribuees / total) * 100 : 0;

    // Statut distribution répartition
    const motifsRepart: Record<string, number> = {};
    factures.forEach(f => {
      if (f.statut_distribution !== "Distribué" && f.statut_distribution !== "A Livrer") {
        motifsRepart[f.statut_distribution] = (motifsRepart[f.statut_distribution] || 0) + 1;
      }
    });

    // Statut par Zone
    const statsZones = db.zones.map(z => {
      const facZone = factures.filter(f => f.zone_id === z.id);
      const tot = facZone.length;
      const dist = facZone.filter(f => f.statut_distribution === "Distribué").length;
      const taux = tot > 0 ? Math.round((dist / tot) * 100) : 0;
      return {
        zone_id: z.id,
        nom: z.nom,
        total: tot,
        distribuees: dist,
        taux_succes: taux
      };
    });

    // Statistiques par Agent Terrain
    const statsAgents = db.users.filter(u => u.role === "Terrain").map(agent => {
      const facAgent = factures.filter(f => f.agent_terrain_id === agent.id);
      const tot = facAgent.length;
      const dist = facAgent.filter(f => f.statut_distribution === "Distribué").length;
      const taux = tot > 0 ? Math.round((dist / tot) * 100) : 0;
      return {
        id: agent.id,
        nom: agent.nom,
        zone_id: agent.zone_id,
        total: tot,
        distribuees: dist,
        taux_succes: taux,
        non_distribuees: facAgent.filter(f => f.statut_distribution !== "Distribué" && f.statut_distribution !== "A Livrer").length
      };
    });

    // Évolution journalière des distributions (les 6 derniers jours)
    const datesMap: Record<string, number> = {};
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setDate(now.getDate() - i);
      const dateStr = d.toISOString().split("T")[0];
      datesMap[dateStr] = 0;
    }

    factures.forEach(f => {
      if (f.statut_distribution === "Distribué" && f.date_distribution) {
        const dateStr = f.date_distribution.split("T")[0];
        if (datesMap[dateStr] !== undefined) {
          datesMap[dateStr]++;
        }
      }
    });

    const evolutionJournaliere = Object.entries(datesMap).map(([date, count]) => ({
      date,
      count
    }));

    res.json({
      summary: {
        total,
        distribuees,
        retours,
        corrigeesBO,
        tauxSucces: Math.round(tauxSucces * 10) / 10
      },
      motifsRepart,
      statsZones,
      statsAgents,
      evolutionJournaliere
    });
  });

  // Configuration de Vite pour le développement
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[GKS LOGISTICS SERVER] Démarré sur le port ${PORT}`);
  });
}

startServer();
