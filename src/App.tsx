import React, { useState, useEffect, useMemo } from "react";
import {
  FileText,
  CheckCircle,
  AlertTriangle,
  MapPin,
  Users,
  TrendingUp,
  Plus,
  Search,
  Download,
  RefreshCw,
  SlidersHorizontal,
  Phone,
  Map,
  UserCheck,
  BarChart3,
  PieChart,
  Calendar,
  ChevronRight,
  Info,
  X,
  ShieldCheck,
  HelpCircle,
  Send,
  Database,
  Trash2,
  UserPlus,
  History,
  Printer,
  Eye,
  Pencil
} from "lucide-react";
import { Zone, User, Facture, StatsResponse, AgentStat, ZoneStat } from "./types";
import { jsPDF } from "jspdf";
import { Login } from "./components/Login";
import { apiFetch } from "./lib/api";
import * as XLSX from "xlsx";

export default function App() {
  // Navigation active : 'dashboard' | 'terrain' | 'backoffice' | 'agents' | 'new-invoice' | 'admin'
  const [token, setToken] = useState<string | null>(localStorage.getItem("token"));
  const [currentUser, setCurrentUser] = useState<User | null>(JSON.parse(localStorage.getItem("user") || "null"));
  const [activeTab, setActiveTab] = useState<string>("dashboard");
  
  useEffect(() => {
    if (currentUser?.role === "Terrain" && activeTab !== "terrain") {
      setActiveTab("terrain");
    }
  }, [currentUser]);

  // Données de l'application
  const [users, setUsers] = useState<User[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [invoices, setInvoices] = useState<Facture[]>([]);
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Période sélectionnée pour la performance des agents
  const [selectedPeriod, setSelectedPeriod] = useState<string>("all");
  const [availablePeriods, setAvailablePeriods] = useState<string[]>([]);
  const [agentPerfMonth, setAgentPerfMonth] = useState<number>(new Date().getMonth());
  const [agentPerfYear, setAgentPerfYear] = useState<number>(new Date().getFullYear());

  // Simulation d'utilisateurs connectés
  const [selectedAgentId, setSelectedAgentId] = useState<string>("");
  const [selectedBOAgentId, setSelectedBOAgentId] = useState<string>("");

  // Toast Notifications
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" | "info" } | null>(null);

  // Recherche et filtres pour le tableau de bord principal
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [filterZone, setFilterZone] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");

  // Back-office selectionné pour traitement
  const [selectedInvoiceBO, setSelectedInvoiceBO] = useState<Facture | null>(null);
  const [boNewAddress, setBoNewAddress] = useState<string>("");
  const [boCorrectionStatus, setBoCorrectionStatus] = useState<Facture["statut_correction_bo"]>("A Traiter");
  const [boReassignZone, setBoReassignZone] = useState<string>("");

  // Terrain selectionné pour mise à jour de statut
  const [selectedInvoiceTerrain, setSelectedInvoiceTerrain] = useState<Facture | null>(null);
  const [terrainStatus, setTerrainStatus] = useState<Facture["statut_distribution"]>("Distribué");
  const [terrainComment, setTerrainComment] = useState<string>("");

  // Formulaire d'ajout de facture
  const [newInvoiceForm, setNewInvoiceForm] = useState({
    nom_client: "",
    numero_appel: "",
    zone_id: "",
    agent_terrain_id: "",
    quartier: "",
    rue_porte: "",
    periode_facture: ""
  });

  // Modal de détail d'un agent pour le manager
  const [selectedAgentDetail, setSelectedAgentDetail] = useState<AgentStat | null>(null);

  // Modal d'historique de facture
  const [selectedInvoiceHistory, setSelectedInvoiceHistory] = useState<Facture | null>(null);

  // Filtres pour le rapport mensuel d'activité Malitel
  const [reportMonth, setReportMonth] = useState<number>(new Date().getMonth());
  const [reportYear, setReportYear] = useState<number>(new Date().getFullYear());

  // Modal de confirmation personnalisée
  const [customConfirm, setCustomConfirm] = useState<{
    title: string;
    message: string;
    actionLabel: string;
    isDangerous?: boolean;
    onConfirm: () => void;
  } | null>(null);

  const requestConfirmation = (
    title: string,
    message: string,
    actionLabel: string,
    onConfirm: () => void,
    isDangerous: boolean = true
  ) => {
    setCustomConfirm({
      title,
      message,
      actionLabel,
      isDangerous,
      onConfirm
    });
  };

  // Terrain Filter States
  const [selectedTerrainQuartier, setSelectedTerrainQuartier] = useState<string>("all");
  const [selectedTerrainStatusFilter, setSelectedTerrainStatusFilter] = useState<string>("all");

  useEffect(() => {
    setSelectedTerrainQuartier("all");
    setSelectedTerrainStatusFilter("all");
  }, [selectedAgentId]);

  // --- OFFLINE MODE & OFFLINE QUEUE STATES ---
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [forceOfflineSimulation, setForceOfflineSimulation] = useState<boolean>(false);
  const [offlineQueue, setOfflineQueue] = useState<any[]>(() => {
    try {
      const saved = localStorage.getItem("offline_invoice_updates");
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });
  const [syncing, setSyncing] = useState<boolean>(false);

  const effectiveOnline = isOnline && !forceOfflineSimulation;

  const saveOfflineQueue = (queue: any[]) => {
    setOfflineQueue(queue);
    localStorage.setItem("offline_invoice_updates", JSON.stringify(queue));
  };

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const queueOfflineUpdate = (id: string, status: Facture["statut_distribution"], comment: string = "") => {
    const newUpdate = {
      id,
      statut_distribution: status,
      commentaire_terrain: comment,
      date_distribution: status === "Distribué" ? new Date().toISOString() : null,
      timestamp: Date.now(),
      agent_nom: activeAgent?.nom || "Agent Terrain",
      agent_role: "Terrain"
    };

    const updatedQueue = [...offlineQueue.filter(item => item.id !== id), newUpdate];
    saveOfflineQueue(updatedQueue);
    showToast(`Modif. enregistrée localement (hors-ligne)`, "info");
  };

  const syncOfflineUpdates = async (currentQueue: any[] = offlineQueue) => {
    if (currentQueue.length === 0) return;
    if (syncing) return;

    try {
      setSyncing(true);
      showToast(`Synchronisation de ${currentQueue.length} facture(s)...`, "info");

      let successCount = 0;
      let failedQueue: any[] = [];

      for (const update of currentQueue) {
        try {
          const res = await apiFetch("/api/invoices/update", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              id: update.id,
              statut_distribution: update.statut_distribution,
              commentaire_terrain: update.commentaire_terrain,
              agent_nom: update.agent_nom,
              agent_role: update.agent_role
            })
          });

          if (res.ok) {
            successCount++;
          } else {
            failedQueue.push(update);
          }
        } catch (err) {
          failedQueue.push(update);
        }
      }

      if (successCount > 0) {
        showToast(`${successCount} facture(s) synchronisée(s) !`, "success");
      }

      if (failedQueue.length > 0) {
        showToast(`${failedQueue.length} facture(s) en échec de sync.`, "error");
      }

      saveOfflineQueue(failedQueue);
      await fetchData();
    } catch (err) {
      console.error(err);
      showToast("Erreur de synchronisation", "error");
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    if (effectiveOnline && offlineQueue.length > 0) {
      syncOfflineUpdates(offlineQueue);
    }
  }, [effectiveOnline]);

  const effectiveInvoices = useMemo(() => {
    if (offlineQueue.length === 0) return invoices;
    return invoices.map(f => {
      const offlineUpdate = offlineQueue.find(up => up.id === f.id);
      if (offlineUpdate) {
        return {
          ...f,
          statut_distribution: offlineUpdate.statut_distribution,
          commentaire_terrain: offlineUpdate.commentaire_terrain,
          date_distribution: offlineUpdate.date_distribution || f.date_distribution
        };
      }
      return f;
    });
  }, [invoices, offlineQueue]);

  // Admin-specific states
  const [adminSubTab, setAdminSubTab] = useState<"agents" | "zones" | "system">("agents");
  
  // Agent Form State
  const [newAgentName, setNewAgentName] = useState<string>("");
  const [newAgentPhone, setNewAgentPhone] = useState<string>("");
  const [newAgentZoneId, setNewAgentZoneId] = useState<string>("");
  const [newAgentQuartiers, setNewAgentQuartiers] = useState<string[]>([]);

  // Agent Edit State
  const [editingAgentId, setEditingAgentId] = useState<string | null>(null);
  const [editAgentName, setEditAgentName] = useState<string>("");
  const [editAgentPhone, setEditAgentPhone] = useState<string>("");
  const [editAgentZoneId, setEditAgentZoneId] = useState<string>("");
  const [editAgentQuartiers, setEditAgentQuartiers] = useState<string[]>([]);

  // Zone Form State
  const [newZoneName, setNewZoneName] = useState<string>("");
  const [newZoneQuartiersInput, setNewZoneQuartiersInput] = useState<string>("");

  // Add quarter to existing zone state
  const [selectedZoneForQuarter, setSelectedZoneForQuarter] = useState<string>("");
  const [newQuarterName, setNewQuarterName] = useState<string>("");

  // Charger toutes les données du serveur
  const fetchData = async (period: string = selectedPeriod) => {
    try {
      setLoading(true);
      const query = period !== "all" ? `?periode=${encodeURIComponent(period)}` : "";
      const [usersRes, zonesRes, invoicesRes, statsRes, allInvoicesRes] = await Promise.all([
        apiFetch("/api/users"),
        apiFetch("/api/zones"),
        apiFetch(`/api/invoices${query}`),
        apiFetch(`/api/stats${query}`),
        apiFetch("/api/invoices")
      ]);

      if (!usersRes.ok || !zonesRes.ok || !invoicesRes.ok || !statsRes.ok) {
        throw new Error("Impossible de charger les données du serveur");
      }

      const usersData: User[] = await usersRes.json();
      const zonesData: Zone[] = await zonesRes.json();
      const invoicesData: Facture[] = await invoicesRes.json();
      const statsData: StatsResponse = await statsRes.json();
      const allInvoicesData: Facture[] = await allInvoicesRes.json();

      const periods = Array.from(new Set(allInvoicesData.map(f => f.periode_facture).filter(Boolean))) as string[];
      setAvailablePeriods(periods);

      setUsers(usersData);
      setZones(zonesData);
      setInvoices(invoicesData);
      setStats(statsData);

      // Auto-sélectionner le premier agent si non défini
      const terrainUsers = usersData.filter(u => u.role === "Terrain");
      if (terrainUsers.length > 0 && !selectedAgentId) {
        setSelectedAgentId(terrainUsers[0].id);
      }
      const boUsers = usersData.filter(u => u.role === "Back-Office");
      if (boUsers.length > 0 && !selectedBOAgentId) {
        setSelectedBOAgentId(boUsers[0].id);
      }

      setError(null);
    } catch (err: any) {
      console.error(err);
      setError("Erreur de connexion avec le serveur. Assurez-vous que le serveur tourne.");
      showToast("Erreur de connexion avec le serveur", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchData(selectedPeriod);
    }
  }, [token, selectedPeriod]);

  // Afficher un message de notification
  const showToast = (message: string, type: "success" | "error" | "info" = "success") => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 4000);
  };

  // Exporter les détails d'une facture spécifique au format PDF imprimable
  const handleExportPDF = (f: Facture) => {
    try {
      const doc = new jsPDF();
      
      // Palette de couleurs (GKS Logistics Style)
      const primaryColor = [20, 20, 20]; // #141414 (Noir profond)
      const accentColor = [249, 115, 22]; // #f97316 (Orange)
      const textColor = [63, 63, 70]; // #3f3f46 (Zinc-600)
      const lightBg = [244, 244, 245]; // #f4f4f5 (Zinc-100)

      // Marges et positions de départ
      let currentY = 15;
      const marginX = 15;
      const pageWidth = doc.internal.pageSize.getWidth();
      const contentWidth = pageWidth - (marginX * 2);

      // --- EN-TÊTE DU DOCUMENT ---
      // Fond d'en-tête principal
      doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.rect(0, 0, pageWidth, 40, "F");

      // Titre principal
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(22);
      doc.text("GKS LOGISTICS", marginX, 18);

      // Sous-titre d'en-tête
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor(200, 200, 200);
      doc.text("RAPPORT DE SUIVI DE LIVRAISON & HISTORIQUE", marginX, 26);

      // Date de génération du document
      const docDate = new Date().toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
      doc.setFont("helvetica", "italic");
      doc.setFontSize(8);
      doc.setTextColor(180, 180, 180);
      doc.text(`Document généré le : ${docDate}`, pageWidth - marginX - 70, 18);

      // Badge Orange de GKS
      doc.setFillColor(accentColor[0], accentColor[1], accentColor[2]);
      doc.rect(pageWidth - marginX - 50, 22, 50, 8, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(255, 255, 255);
      doc.text("RAPPORT OFFICIEL", pageWidth - marginX - 45, 27);

      // Réinitialiser la couleur du texte à normal
      doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);

      currentY = 52;

      // --- INFORMATIONS DE LA FACTURE ---
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.text(`FACTURE ID : ${f.id}`, marginX, currentY);

      currentY += 6;

      // Ligne d'accent orange sous le titre
      doc.setDrawColor(accentColor[0], accentColor[1], accentColor[2]);
      doc.setLineWidth(1);
      doc.line(marginX, currentY, pageWidth - marginX, currentY);

      currentY += 8;

      // Encadré gris des détails du client
      doc.setFillColor(lightBg[0], lightBg[1], lightBg[2]);
      doc.setDrawColor(228, 228, 231); // border-zinc-200
      doc.setLineWidth(0.5);
      doc.rect(marginX, currentY, contentWidth, 54, "FD");

      // Titre encadré
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.text("DETAILS ET COORDONNEES DE LA COMMANDE", marginX + 5, currentY + 7);

      doc.setDrawColor(212, 212, 216); // zinc-300
      doc.line(marginX + 5, currentY + 11, pageWidth - marginX - 5, currentY + 11);

      // Contenu de l'encadré (Grid-like layout)
      doc.setFontSize(9);
      doc.setFont("helvetica", "bold");
      doc.text("Client :", marginX + 5, currentY + 18);
      doc.setFont("helvetica", "normal");
      doc.text(f.nom_client || "Non spécifié", marginX + 35, currentY + 18);

      doc.setFont("helvetica", "bold");
      doc.text("Numero :", marginX + 5, currentY + 24);
      doc.setFont("helvetica", "normal");
      doc.text(f.numero_appel || "Non renseigne", marginX + 35, currentY + 24);

      doc.setFont("helvetica", "bold");
      doc.text("Zone assignee :", marginX + 5, currentY + 30);
      doc.setFont("helvetica", "normal");
      const zoneNom = zones.find(z => z.id === f.zone_id)?.nom || f.zone_id;
      doc.text(zoneNom.toUpperCase(), marginX + 35, currentY + 30);

      let currentInfoY = currentY + 36;
      if (f.periode_facture) {
        doc.setFont("helvetica", "bold");
        doc.text("Période :", marginX + 5, currentInfoY);
        doc.setFont("helvetica", "normal");
        doc.text(f.periode_facture, marginX + 35, currentInfoY);
        currentInfoY += 6;
      }

      doc.setFont("helvetica", "bold");
      doc.text("Adresse :", marginX + 5, currentInfoY);
      doc.setFont("helvetica", "normal");
      const adresseComplete = [f.quartier, f.rue_porte].filter(Boolean).join(" - ");
      // Gérer le retour à la ligne automatique pour l'adresse
      const splitAdresseInitiale = doc.splitTextToSize(adresseComplete || "", contentWidth - 45);
      doc.text(splitAdresseInitiale, marginX + 35, currentInfoY);

      // Calculer l'espace supplémentaire si l'adresse fait plusieurs lignes
      const adresseLinesCount = splitAdresseInitiale.length || 1;
      const adresseOffset = (adresseLinesCount - 1) * 4;

      if (f.nouvelle_adresse_bo) {
        doc.setFont("helvetica", "bold");
        doc.setTextColor(16, 124, 65); // Vert pour l'adresse corrigée
        doc.text("Adresse Corrigee :", marginX + 5, currentInfoY + 6 + adresseOffset);
        doc.setFont("helvetica", "bold");
        const splitAdresseBO = doc.splitTextToSize(f.nouvelle_adresse_bo, contentWidth - 45);
        doc.text(splitAdresseBO, marginX + 35, currentInfoY + 6 + adresseOffset);
        doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
        currentInfoY += (splitAdresseBO.length * 4) + 6 + adresseOffset;
      } else {
        currentInfoY += adresseOffset;
      }

      currentY = currentInfoY + 18;

      // --- STATUT ACTUEL DE LA LIVRAISON ---
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text("STATUT ACTUEL DU FLUX LOGISTIQUE", marginX, currentY);
      
      currentY += 5;
      doc.setDrawColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.line(marginX, currentY, pageWidth - marginX, currentY);

      currentY += 8;

      // Tableau simple de statuts
      doc.setFillColor(lightBg[0], lightBg[1], lightBg[2]);
      doc.rect(marginX, currentY, contentWidth, 18, "F");

      // Statut Distribution (Terrain)
      doc.setFontSize(9);
      doc.setFont("helvetica", "bold");
      doc.text("STATUT TERRAIN :", marginX + 5, currentY + 11);
      
      // Style en fonction du statut
      let distribStatusColor = [100, 100, 100];
      if (f.statut_distribution === "Distribué") {
        distribStatusColor = [16, 124, 65]; // Vert
      } else if (f.statut_distribution === "A Livrer") {
        distribStatusColor = [217, 119, 6]; // Orange/Jaune
      } else {
        distribStatusColor = [220, 38, 38]; // Rouge pour les anomalies (Refus, Absent, Adresse Incomplète, etc.)
      }

      doc.setTextColor(distribStatusColor[0], distribStatusColor[1], distribStatusColor[2]);
      doc.text(f.statut_distribution.toUpperCase(), marginX + 42, currentY + 11);

      // Statut Correction BO (Bureau)
      doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.setFont("helvetica", "bold");
      doc.text("STATUT BACK-OFFICE :", marginX + 90, currentY + 11);

      let boStatusColor = [100, 100, 100];
      if (f.statut_correction_bo === "Corrigé") {
        boStatusColor = [16, 124, 65]; // Vert
      } else if (f.statut_correction_bo === "En Cours") {
        boStatusColor = [217, 119, 6]; // Orange
      } else if (f.statut_correction_bo === "Retour Définitif") {
        boStatusColor = [220, 38, 38]; // Rouge
      } else {
        boStatusColor = [75, 85, 99]; // Gris pour "A Traiter"
      }

      doc.setTextColor(boStatusColor[0], boStatusColor[1], boStatusColor[2]);
      doc.text(f.statut_correction_bo.toUpperCase(), marginX + 135, currentY + 11);

      // Reset text color
      doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);

      currentY += 26;

      // --- JOURNAL HISTORIQUE DES CHANGEMENTS ---
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text("HISTORIQUE COMPLET DES ACTIONS ET CHANGEMENTS (JOURNAL DE SUIVI)", marginX, currentY);

      currentY += 5;
      doc.setDrawColor(accentColor[0], accentColor[1], accentColor[2]);
      doc.line(marginX, currentY, pageWidth - marginX, currentY);

      currentY += 8;

      if (!f.history || f.history.length === 0) {
        doc.setFont("helvetica", "italic");
        doc.setFontSize(9);
        doc.setTextColor(120, 120, 120);
        doc.text("Aucun changement d'etat ou commentaire n'est encore enregistre pour cette facture.", marginX + 5, currentY + 5);
      } else {
        // En-têtes du tableau d'historique
        doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
        doc.rect(marginX, currentY, contentWidth, 8, "F");

        doc.setFontSize(8);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(255, 255, 255);
        doc.text("DATE", marginX + 4, currentY + 5.5);
        doc.text("INTERVENANT (ROLE)", marginX + 38, currentY + 5.5);
        doc.text("EVOLUTION DES STATUTS", marginX + 85, currentY + 5.5);
        doc.text("COMMENTAIRE / OBSERVATIONS", marginX + 132, currentY + 5.5);

        doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
        currentY += 8;

        // Rendu de chaque ligne d'historique
        f.history.forEach((entry, idx) => {
          // Gestion du saut de page automatique si l'espace devient insuffisant
          if (currentY > 265) {
            doc.addPage();
            currentY = 15;

            // En-tête de tableau répété sur la nouvelle page
            doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
            doc.rect(marginX, currentY, contentWidth, 8, "F");

            doc.setFontSize(8);
            doc.setFont("helvetica", "bold");
            doc.setTextColor(255, 255, 255);
            doc.text("DATE", marginX + 4, currentY + 5.5);
            doc.text("INTERVENANT (ROLE)", marginX + 38, currentY + 5.5);
            doc.text("EVOLUTION DES STATUTS", marginX + 85, currentY + 5.5);
            doc.text("COMMENTAIRE / OBSERVATIONS", marginX + 132, currentY + 5.5);

            doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
            currentY += 8;
          }

          // Alterner la couleur de fond des lignes
          if (idx % 2 === 1) {
            doc.setFillColor(lightBg[0], lightBg[1], lightBg[2]);
            doc.rect(marginX, currentY, contentWidth, 14, "F");
          }

          // Formater la date de l'entrée
          const dateStr = new Date(entry.date).toLocaleString('fr-FR', {
            dateStyle: 'short',
            timeStyle: 'short'
          });

          doc.setFont("helvetica", "normal");
          doc.setFontSize(8);
          doc.text(dateStr, marginX + 4, currentY + 8);

          // Agent & Rôle
          doc.setFont("helvetica", "bold");
          doc.text(`${entry.agent_nom}`, marginX + 38, currentY + 6.5);
          doc.setFont("helvetica", "normal");
          doc.setFontSize(7.5);
          doc.setTextColor(100, 100, 100);
          doc.text(`(${entry.agent_role})`, marginX + 38, currentY + 11.5);
          doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);

          // Transition de statut
          doc.setFontSize(8);
          doc.setFont("helvetica", "bold");
          const transitionText = `${entry.statut_precedent} -> ${entry.statut_nouveau}`;
          doc.text(transitionText, marginX + 85, currentY + 8);

          // Commentaire
          doc.setFont("helvetica", "italic");
          doc.setFontSize(7.5);
          const commentText = entry.commentaire ? `"${entry.commentaire}"` : "Aucune observation";
          const splitComment = doc.splitTextToSize(commentText, contentWidth - 134);
          doc.text(splitComment, marginX + 132, currentY + 6.5);

          currentY += 14;
        });
      }

      // --- PIED DE PAGE ---
      doc.setDrawColor(228, 228, 231);
      doc.setLineWidth(0.5);
      doc.line(marginX, 280, pageWidth - marginX, 280);

      doc.setFont("helvetica", "italic");
      doc.setFontSize(7);
      doc.setTextColor(140, 140, 140);
      doc.text("GKS Logistics SAS - Systeme Automatise de Suivi de Facturation.", marginX, 285);
      doc.text("Page 1 sur 1", pageWidth - marginX - 20, 285);

      // Sauvegarder le fichier PDF
      doc.save(`Rapport_GKS_Facture_${f.id}.pdf`);
      showToast("Fichier PDF exporte avec succes !", "success");
    } catch (error) {
      console.error("PDF generation failed:", error);
      showToast("Erreur lors de l'exportation du PDF", "error");
    }
  };

  // Exporter le rapport mensuel de distribution consolidé GKS LOGISTICS - Malitel
  const handleExportMonthlyReport = (month: number, year: number) => {
    try {
      const doc = new jsPDF();
      const monthNames = [
        "Janvier", "Fevrier", "Mars", "Avril", "Mai", "Juin",
        "Juillet", "Aout", "Septembre", "Octobre", "Novembre", "Decembre"
      ];
      const selectedMonthName = monthNames[month];

      // Palette de couleurs (GKS Logistics & Malitel Style)
      const primaryColor = [20, 20, 20]; // #141414 (Noir profond)
      const accentColor = [249, 115, 22]; // #f97316 (Orange)
      const textColor = [63, 63, 70]; // #3f3f46
      const lightBg = [244, 244, 245];

      // Marges et dimensions
      const marginX = 15;
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const contentWidth = pageWidth - (marginX * 2);
      let currentY = 15;

      // Helper function to check if is same month/year
      const isSameMonth = (dateStr: string) => {
        if (!dateStr) return false;
        const d = new Date(dateStr);
        return d.getMonth() === month && d.getFullYear() === year;
      };

      // Filter invoices
      const periodInvoices = invoices.filter(f => isSameMonth(f.date_creation));
      const totalCount = periodInvoices.length;
      const deliveredCount = periodInvoices.filter(f => f.statut_distribution === "Distribué").length;
      const pendingCount = periodInvoices.filter(f => f.statut_distribution === "A Livrer").length;
      const returnedCount = totalCount - deliveredCount - pendingCount;
      const successRate = totalCount > 0 ? Math.round((deliveredCount / totalCount) * 100) : 0;
      const corrigeesBOCount = periodInvoices.filter(f => f.statut_correction_bo === "Corrigé").length;

      // --- EN-TÊTE DE CO-BRANDING ---
      // Fond principal
      doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.rect(0, 0, pageWidth, 42, "F");

      // Titre GKS LOGISTICS
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(20);
      doc.text("GKS LOGISTICS", marginX, 18);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(200, 200, 200);
      doc.text("PARTENAIRE DE DISTRIBUTION OFFICIEL MALITEL S.A.", marginX, 25);

      // Titre MALITEL S.A. à droite
      doc.setFont("helvetica", "bold");
      doc.setFontSize(18);
      doc.setTextColor(59, 130, 246); // Bleu Malitel dynamique
      doc.text("MALITEL S.A.", pageWidth - marginX - 52, 18);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(180, 180, 180);
      doc.text("Reseau National de Telecommunications du Mali", pageWidth - marginX - 68, 25);

      // Bandeau de période orange
      doc.setFillColor(accentColor[0], accentColor[1], accentColor[2]);
      doc.rect(0, 32, pageWidth, 10, "F");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(255, 255, 255);
      doc.text(`RAPPORT MENSUEL DE DISTRIBUTION - PERIODE : ${selectedMonthName.toUpperCase()} ${year}`, marginX, 38.5);

      doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      currentY = 54;

      // --- SYNTHÈSE EXÉCUTIVE ---
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.text("I. SYNTHESE EXECUTIVE DU MOIS", marginX, currentY);

      currentY += 4;
      doc.setDrawColor(accentColor[0], accentColor[1], accentColor[2]);
      doc.setLineWidth(1);
      doc.line(marginX, currentY, pageWidth - marginX, currentY);

      currentY += 8;

      // Rendu de 4 KPI Boxes
      const colWidth = (contentWidth - 9) / 4; // 4 colonnes
      
      // Box 1 : Total Factures
      doc.setFillColor(lightBg[0], lightBg[1], lightBg[2]);
      doc.setDrawColor(228, 228, 231);
      doc.rect(marginX, currentY, colWidth, 22, "FD");
      doc.setFontSize(7.5);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(110, 110, 110);
      doc.text("FACTURES IMPORTEES", marginX + 3, currentY + 6);
      doc.setFontSize(14);
      doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.text(totalCount.toString(), marginX + 3, currentY + 16);

      // Box 2 : Distribuées (Succès)
      doc.setFillColor(lightBg[0], lightBg[1], lightBg[2]);
      doc.rect(marginX + colWidth + 3, currentY, colWidth, 22, "FD");
      doc.setFontSize(7.5);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(110, 110, 110);
      doc.text("LIVREES (SUCCES)", marginX + colWidth + 6, currentY + 6);
      doc.setFontSize(14);
      doc.setTextColor(16, 124, 65); // Vert
      doc.text(deliveredCount.toString(), marginX + colWidth + 6, currentY + 16);

      // Box 3 : Taux de succès
      doc.setFillColor(lightBg[0], lightBg[1], lightBg[2]);
      doc.rect(marginX + (colWidth * 2) + 6, currentY, colWidth, 22, "FD");
      doc.setFontSize(7.5);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(110, 110, 110);
      doc.text("TAUX DE REUSSITE", marginX + (colWidth * 2) + 9, currentY + 6);
      doc.setFontSize(14);
      doc.setTextColor(249, 115, 22); // Orange
      doc.text(`${successRate}%`, marginX + (colWidth * 2) + 9, currentY + 16);

      // Box 4 : Retours / Anomalies
      doc.setFillColor(lightBg[0], lightBg[1], lightBg[2]);
      doc.rect(marginX + (colWidth * 3) + 9, currentY, colWidth, 22, "FD");
      doc.setFontSize(7.5);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(110, 110, 110);
      doc.text("RETOURS / ANOMALIES", marginX + (colWidth * 3) + 12, currentY + 6);
      doc.setFontSize(14);
      doc.setTextColor(220, 38, 38); // Rouge
      doc.text(returnedCount.toString(), marginX + (colWidth * 3) + 12, currentY + 16);

      currentY += 28;

      // Description text
      doc.setTextColor(textColor[0], textColor[1], textColor[2]);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      const synthText = `Au cours de la periode de distribution de ${selectedMonthName} ${year}, les agents de terrain de GKS Logistics ont traite un volume total de ${totalCount} factures d'abonnes Malitel. Parmi ces factures, ${deliveredCount} ont ete remises directement a leurs destinataires conformement aux protocoles, soit un taux de reussite global de ${successRate}%. Un total de ${returnedCount} factures n'a pas pu etre distribue au premier passage terrain. Les anomalies d'adresse ont ete escaladees au Back-Office, menant a ${corrigeesBOCount} corrections et re-planifications de livraisons.`;
      const splitSynthText = doc.splitTextToSize(synthText, contentWidth);
      doc.text(splitSynthText, marginX, currentY);

      currentY += 24;

      // --- SECTION II : PERFORMANCE PAR ZONE GEOGRAPHIQUE ---
      doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.text("II. PERFORMANCE LOGISTIQUE PAR ZONE", marginX, currentY);

      currentY += 4;
      doc.setDrawColor(accentColor[0], accentColor[1], accentColor[2]);
      doc.line(marginX, currentY, pageWidth - marginX, currentY);

      currentY += 8;

      // En-tête de tableau
      doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.rect(marginX, currentY, contentWidth, 8, "F");

      doc.setFontSize(8);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(255, 255, 255);
      doc.text("ZONE LOGISTIQUE", marginX + 4, currentY + 5.5);
      doc.text("TOTAL FACTURES", marginX + 85, currentY + 5.5);
      doc.text("LIVREES", marginX + 115, currentY + 5.5);
      doc.text("TAUX REUSSITE", marginX + 145, currentY + 5.5);
      doc.text("RETOURS", marginX + 175, currentY + 5.5);

      doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      currentY += 8;

      // Rows for each zone
      zones.forEach((z, idx) => {
        const zonePeriodInvoices = periodInvoices.filter(f => f.zone_id === z.id);
        const zTotal = zonePeriodInvoices.length;
        const zDelivered = zonePeriodInvoices.filter(f => f.statut_distribution === "Distribué").length;
        const zReturned = zTotal - zDelivered - zonePeriodInvoices.filter(f => f.statut_distribution === "A Livrer").length;
        const zSuccessRate = zTotal > 0 ? Math.round((zDelivered / zTotal) * 100) : 0;

        // Alterner couleur de fond
        if (idx % 2 === 1) {
          doc.setFillColor(lightBg[0], lightBg[1], lightBg[2]);
          doc.rect(marginX, currentY, contentWidth, 10, "F");
        }

        doc.setFont("helvetica", "bold");
        doc.setFontSize(8);
        const zoneShortName = z.nom.split(" - ")[0] || z.nom;
        const zoneSubtext = z.nom.split(" - ")[1] ? ` (${z.nom.split(" - ")[1]})` : "";
        
        doc.text(zoneShortName, marginX + 4, currentY + 6.5);
        
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        doc.setTextColor(110, 110, 110);
        doc.text(zoneSubtext, marginX + 34, currentY + 6.5);

        doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
        doc.setFont("helvetica", "mono");
        doc.setFontSize(8);
        doc.text(zTotal.toString(), marginX + 85, currentY + 6.5);
        doc.text(zDelivered.toString(), marginX + 115, currentY + 6.5);
        
        doc.setFont("helvetica", "bold");
        if (zSuccessRate > 60) doc.setTextColor(16, 124, 65);
        else if (zSuccessRate > 30) doc.setTextColor(217, 119, 6);
        else doc.setTextColor(220, 38, 38);
        
        doc.text(`${zSuccessRate}%`, marginX + 145, currentY + 6.5);

        doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
        doc.setFont("helvetica", "normal");
        doc.text(zReturned.toString(), marginX + 175, currentY + 6.5);

        currentY += 10;
      });

      currentY += 8;

      // --- SECTION III : MOTIFS DE NON-DISTRIBUTION (TERRAIN) ---
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.text("III. ANALYSE ET REPARTITION DES MOTIFS D'ANOMALIE", marginX, currentY);

      currentY += 4;
      doc.setDrawColor(accentColor[0], accentColor[1], accentColor[2]);
      doc.line(marginX, currentY, pageWidth - marginX, currentY);

      currentY += 8;

      const periodMotifs: { [key: string]: number } = {};
      periodInvoices.forEach(f => {
        if (f.statut_distribution !== "Distribué" && f.statut_distribution !== "A Livrer") {
          periodMotifs[f.statut_distribution] = (periodMotifs[f.statut_distribution] || 0) + 1;
        }
      });

      if (Object.keys(periodMotifs).length === 0) {
        doc.setFont("helvetica", "italic");
        doc.setFontSize(8.5);
        doc.setTextColor(120, 120, 120);
        doc.text("Aucun echec de distribution ou motif d'anomalie n'a ete signale sur cette periode.", marginX + 4, currentY + 6);
        currentY += 12;
      } else {
        doc.setFontSize(8);
        doc.setFont("helvetica", "bold");
        doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
        doc.rect(marginX, currentY, contentWidth, 8, "F");
        doc.setTextColor(255, 255, 255);
        doc.text("MOTIF DE NON-LIVRAISON SIGNALÉ PAR LES AGENTS", marginX + 4, currentY + 5.5);
        doc.text("OCCURRENCES", marginX + 110, currentY + 5.5);
        doc.text("PERCENTAGE DU TOTAL DES RETOURS", marginX + 140, currentY + 5.5);

        doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
        currentY += 8;

        Object.entries(periodMotifs).forEach(([motif, count], idx) => {
          const totalRet = returnedCount || 1;
          const pct = Math.round((count / totalRet) * 100);

          if (idx % 2 === 1) {
            doc.setFillColor(lightBg[0], lightBg[1], lightBg[2]);
            doc.rect(marginX, currentY, contentWidth, 9, "F");
          }

          doc.setFont("helvetica", "bold");
          doc.setFontSize(8);
          doc.text(motif.toUpperCase(), marginX + 4, currentY + 6);

          doc.setFont("helvetica", "normal");
          doc.text(count.toString(), marginX + 110, currentY + 6);
          doc.text(`${pct}%`, marginX + 140, currentY + 6);

          currentY += 9;
        });
      }

      currentY += 14;

      // --- CADRES DE SIGNATURES OFFICIELLES ---
      // Si la position Y approche du bas de la page, faire un saut de page pour que les signatures ne soient pas coupées.
      if (currentY > 230) {
        doc.addPage();
        currentY = 25;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.text("IV. SIGNATURES POUR VALIDATION ET TRANSMISSION DE FIN DE PERIODE", marginX, currentY);

      currentY += 4;
      doc.setDrawColor(accentColor[0], accentColor[1], accentColor[2]);
      doc.line(marginX, currentY, pageWidth - marginX, currentY);

      currentY += 8;

      doc.setFillColor(lightBg[0], lightBg[1], lightBg[2]);
      doc.setDrawColor(212, 212, 216);
      doc.rect(marginX, currentY, contentWidth, 38, "FD");

      // Cadre de signature GKS Logistics (gauche)
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.text("POUR GKS LOGISTICS S.A.", marginX + 8, currentY + 8);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(100, 100, 100);
      doc.text("Le Directeur des Operations Logistiques,", marginX + 8, currentY + 14);
      doc.text("Mention 'Lu et Approuve' :", marginX + 8, currentY + 22);
      
      // Cadre de signature Malitel S.A. (droite)
      doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.setFont("helvetica", "bold");
      doc.text("POUR MALITEL S.A.", marginX + 110, currentY + 8);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(100, 100, 100);
      doc.text("Le Superviseur de la Distribution Facturation,", marginX + 110, currentY + 14);
      doc.text("Mention 'Lu et Verifie' :", marginX + 110, currentY + 22);

      // --- PIED DE PAGE ---
      doc.setDrawColor(228, 228, 231);
      doc.setLineWidth(0.5);
      doc.line(marginX, 280, pageWidth - marginX, 280);

      doc.setFont("helvetica", "italic");
      doc.setFontSize(7);
      doc.setTextColor(140, 140, 140);
      doc.text("Rapport Periodique Officiel GKS LOGISTICS - MALITEL - Bamako, Mali. Document confidentiel et de reference.", marginX, 285);
      doc.text("Page 1 sur 1", pageWidth - marginX - 20, 285);

      // Sauvegarder le fichier PDF
      doc.save(`Rapport_Mensuel_GKS_Malitel_${selectedMonthName}_${year}.pdf`);
      showToast("Rapport mensuel de distribution exporte !", "success");
    } catch (error) {
      console.error("Monthly report export failed:", error);
      showToast("Erreur lors de l'exportation du rapport mensuel", "error");
    }
  };

  // Réinitialiser la base de données
  const handleResetDB = () => {
    requestConfirmation(
      "Réinitialiser la base de données",
      "Voulez-vous vraiment réinitialiser toutes les données aux valeurs d'usine ? Vos modifications actuelles de factures, d'agents et de zones géographiques seront définitivement supprimées et remplacées par les données de démonstration.",
      "Réinitialiser",
      async () => {
        try {
          setLoading(true);
          const res = await apiFetch("/api/reset", { method: "POST" });
          if (res.ok) {
            showToast("Base de données réinitialisée !", "success");
            await fetchData();
          } else {
            throw new Error("Erreur de réinitialisation");
          }
        } catch (err) {
          showToast("Erreur lors de la réinitialisation", "error");
        } finally {
          setLoading(false);
        }
      },
      true
    );
  };

  // Créer un nouvel Agent Terrain
  const handleCreateAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAgentName || !newAgentPhone) {
      showToast("Veuillez saisir le nom et le numéro de téléphone de l'agent", "error");
      return;
    }
    try {
      setLoading(true);
      const res = await apiFetch("/api/users/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nom: newAgentName,
          telephone: newAgentPhone,
          zone_id: newAgentZoneId || null,
          quartiers: newAgentQuartiers
        })
      });
      if (res.ok) {
        showToast(`Agent ${newAgentName} créé avec succès !`, "success");
        setNewAgentName("");
        setNewAgentPhone("");
        setNewAgentZoneId("");
        setNewAgentQuartiers([]);
        await fetchData();
      } else {
        const data = await res.json();
        showToast(data.error || "Erreur de création de l'agent", "error");
      }
    } catch (err) {
      showToast("Erreur de communication avec le serveur", "error");
    } finally {
      setLoading(false);
    }
  };

  // Supprimer un Agent
  const handleDeleteAgent = (id: string, name: string) => {
    requestConfirmation(
      "Supprimer un agent",
      `Voulez-vous vraiment supprimer définitivement l'agent terrain "${name}" de la plateforme ? Ses assignations de zone seront supprimées, mais les factures historisées resteront associées à son nom.`,
      "Supprimer",
      async () => {
        try {
          setLoading(true);
          const res = await apiFetch(`/api/users/${id}`, { method: "DELETE" });
          if (res.ok) {
            showToast(`Agent ${name} supprimé`, "success");
            await fetchData();
          } else {
            showToast("Erreur lors de la suppression de l'agent", "error");
          }
        } catch (err) {
          showToast("Erreur de connexion au serveur", "error");
        } finally {
          setLoading(false);
        }
      },
      true
    );
  };

  // Modifier la Zone d'un Agent
  const handleUpdateAgentZone = async (user_id: string, zone_id: string) => {
    try {
      setLoading(true);
      const res = await apiFetch("/api/users/update-zone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id, zone_id: zone_id || null })
      });
      if (res.ok) {
        showToast("Zone assignée avec succès !", "success");
        await fetchData();
      } else {
        showToast("Erreur lors de l'assignation de la zone", "error");
      }
    } catch (err) {
      showToast("Erreur de connexion au serveur", "error");
    } finally {
      setLoading(false);
    }
  };

  // Modifier un Agent
  const handleEditAgentSave = async () => {
    if (!editAgentName || !editAgentPhone || !editingAgentId) {
      showToast("Veuillez saisir le nom et le numéro de téléphone", "error");
      return;
    }
    try {
      setLoading(true);
      const res = await apiFetch(`/api/users/${editingAgentId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nom: editAgentName,
          telephone: editAgentPhone,
          zone_id: editAgentZoneId || null,
          quartiers: editAgentQuartiers
        })
      });
      if (res.ok) {
        showToast("Agent modifié avec succès", "success");
        setEditingAgentId(null);
        await fetchData();
      } else {
        const data = await res.json();
        showToast(data.error || "Erreur lors de la modification", "error");
      }
    } catch (error) {
      console.error(error);
      showToast("Erreur de connexion", "error");
    } finally {
      setLoading(false);
    }
  };

  // Créer une nouvelle Zone
  const handleCreateZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newZoneName) {
      showToast("Le nom de la zone est requis", "error");
      return;
    }
    const quarters = newZoneQuartiersInput
      ? newZoneQuartiersInput.split(",").map(q => q.trim()).filter(Boolean)
      : [];
    try {
      setLoading(true);
      const res = await apiFetch("/api/zones/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nom: newZoneName, quartiers: quarters })
      });
      if (res.ok) {
        showToast(`Zone ${newZoneName} créée avec succès !`, "success");
        setNewZoneName("");
        setNewZoneQuartiersInput("");
        await fetchData();
      } else {
        showToast("Erreur lors de la création de la zone", "error");
      }
    } catch (err) {
      showToast("Erreur de connexion au serveur", "error");
    } finally {
      setLoading(false);
    }
  };

  // Ajouter un quartier à une zone existante
  const handleAddQuarterToZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedZoneForQuarter || !newQuarterName) {
      showToast("Veuillez sélectionner une zone et saisir le nom du quartier", "error");
      return;
    }
    const zone = zones.find(z => z.id === selectedZoneForQuarter);
    if (!zone) return;

    const currentQuartiers = zone.quartiers || [];
    if (currentQuartiers.includes(newQuarterName.trim())) {
      showToast("Ce quartier existe déjà dans cette zone !", "error");
      return;
    }

    const updatedQuartiers = [...currentQuartiers, newQuarterName.trim()];

    try {
      setLoading(true);
      const res = await apiFetch("/api/zones/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selectedZoneForQuarter, quartiers: updatedQuartiers })
      });
      if (res.ok) {
        showToast(`Quartier "${newQuarterName}" ajouté à la zone !`, "success");
        setNewQuarterName("");
        await fetchData();
      } else {
        showToast("Erreur lors de l'ajout du quartier", "error");
      }
    } catch (err) {
      showToast("Erreur de connexion au serveur", "error");
    } finally {
      setLoading(false);
    }
  };

  // Supprimer un quartier d'une zone
  const handleRemoveQuarterFromZone = (zoneId: string, quarterToRemove: string) => {
    const zone = zones.find(z => z.id === zoneId);
    if (!zone) return;

    requestConfirmation(
      "Retirer un quartier",
      `Voulez-vous vraiment retirer le quartier "${quarterToRemove}" de la zone logistique "${zone.nom}" ?`,
      "Retirer",
      async () => {
        const updatedQuartiers = (zone.quartiers || []).filter(q => q !== quarterToRemove);

        try {
          setLoading(true);
          const res = await apiFetch("/api/zones/update", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: zoneId, quartiers: updatedQuartiers })
          });
          if (res.ok) {
            showToast(`Quartier supprimé avec succès !`, "success");
            await fetchData();
          } else {
            showToast("Erreur lors de la suppression du quartier", "error");
          }
        } catch (err) {
          showToast("Erreur de connexion au serveur", "error");
        } finally {
          setLoading(false);
        }
      },
      false
    );
  };

  // Supprimer une Zone
  const handleDeleteZone = (id: string, name: string) => {
    const cleanName = name.split(" (")[0];
    requestConfirmation(
      "Supprimer une zone logistique",
      `Voulez-vous vraiment supprimer définitivement la zone logistique "${cleanName}" ? Tous les agents et factures associés à cette zone seront automatiquement désassignés.`,
      "Supprimer",
      async () => {
        try {
          setLoading(true);
          const res = await apiFetch(`/api/zones/${id}`, { method: "DELETE" });
          if (res.ok) {
            showToast(`Zone "${cleanName}" supprimée`, "success");
            await fetchData();
          } else {
            showToast("Erreur lors de la suppression de la zone", "error");
          }
        } catch (err) {
          showToast("Erreur de connexion au serveur", "error");
        } finally {
          setLoading(false);
        }
      },
      true
    );
  };

  // Mettre à jour instantanément la distribution d'une facture
  const handleInstantUpdateStatus = async (id: string, status: Facture["statut_distribution"], comment: string = "") => {
    if (!effectiveOnline) {
      queueOfflineUpdate(id, status, comment);
      return;
    }

    try {
      setLoading(true);
      const res = await apiFetch("/api/invoices/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          statut_distribution: status,
          commentaire_terrain: comment,
          agent_nom: activeAgent?.nom || "Agent Terrain",
          agent_role: "Terrain"
        })
      });

      if (res.ok) {
        showToast(`Facture mise à jour : ${status === "Distribué" ? "LIVRÉE" : "À LIVRER"}`, "success");
        await fetchData();
      } else {
        throw new Error();
      }
    } catch (err) {
      console.warn("Échec de la mise à jour directe, mise en file d'attente hors-ligne", err);
      queueOfflineUpdate(id, status, comment);
    } finally {
      setLoading(false);
    }
  };

  // Mettre à jour une distribution (Terrain)
  const handleUpdateDistribution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoiceTerrain) return;

    if (!effectiveOnline) {
      queueOfflineUpdate(selectedInvoiceTerrain.id, terrainStatus, terrainComment);
      setSelectedInvoiceTerrain(null);
      setTerrainComment("");
      return;
    }

    try {
      const res = await apiFetch("/api/invoices/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedInvoiceTerrain.id,
          statut_distribution: terrainStatus,
          commentaire_terrain: terrainComment,
          agent_nom: activeAgent?.nom || "Agent Terrain",
          agent_role: "Terrain"
        })
      });

      if (res.ok) {
        showToast(`Statut de ${selectedInvoiceTerrain.id} mis à jour avec succès`, "success");
        setSelectedInvoiceTerrain(null);
        setTerrainComment("");
        await fetchData();
      } else {
        throw new Error();
      }
    } catch (err) {
      console.warn("Échec de la mise à jour directe, mise en file d'attente hors-ligne", err);
      queueOfflineUpdate(selectedInvoiceTerrain.id, terrainStatus, terrainComment);
      setSelectedInvoiceTerrain(null);
      setTerrainComment("");
    }
  };

  // Saisir une correction BO
  const handleCorrectBO = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoiceBO) return;

    try {
      const res = await apiFetch("/api/invoices/correct", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedInvoiceBO.id,
          statut_correction_bo: boCorrectionStatus,
          nouvelle_adresse_bo: boNewAddress,
          reassigner_zone_id: boReassignZone || undefined,
          agent_nom: activeBOAgent?.nom || "Agent Back-Office",
          agent_role: "Back-Office"
        })
      });

      if (res.ok) {
        showToast(`Traitement BO de ${selectedInvoiceBO.id} enregistré`, "success");
        setSelectedInvoiceBO(null);
        setBoNewAddress("");
        setBoReassignZone("");
        await fetchData();
      } else {
        throw new Error();
      }
    } catch (err) {
      showToast("Erreur lors de l'enregistrement de la correction", "error");
    }
  };

  // Créer une facture
  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newInvoiceForm.nom_client || !newInvoiceForm.zone_id) {
      showToast("Veuillez remplir les champs obligatoires (*)", "error");
      return;
    }

    const phoneClean = newInvoiceForm.numero_appel.replace(/[\s-]/g, '');
    const isValidPhone = /^(?:(?:\+|00)\d{1,4})?\d{8}$/.test(phoneClean);
    if (!isValidPhone) {
      showToast("Format de numéro invalide (ex: +223 76543210 ou 76543210)", "error");
      return;
    }

    try {
      const res = await apiFetch("/api/invoices/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...newInvoiceForm,
          agent_nom: activeBOAgent?.nom || "Back-Office",
          agent_role: "Back-Office"
        })
      });

      if (res.ok) {
        showToast("Nouvelle facture créée avec succès !", "success");
        setNewInvoiceForm({
          nom_client: "",
          numero_appel: "",
          zone_id: "",
          agent_terrain_id: "",
          quartier: "",
          rue_porte: "",
          periode_facture: ""
        });
        await fetchData();
        setActiveTab("dashboard");
      } else {
        throw new Error();
      }
    } catch (err) {
      showToast("Erreur lors de la création de la facture", "error");
    }
  };

  const handleDownloadTemplate = () => {
    const ws = XLSX.utils.json_to_sheet([
      {
        nom_client: "Seydou Keita",
        numero_appel: "+223 76 54 32 10",
        zone_id: "z1",
        quartier: "Baco-Djicoroni",
        rue_porte: "Rue 10, Porte 50",
        periode_facture: "Juin 2026"
      },
      {
        nom_client: "Oumar Traoré",
        numero_appel: "76543210",
        zone_id: "z2",
        quartier: "Hamdallaye",
        rue_porte: "Rue 12, Porte 10",
        periode_facture: "Juin 2026"
      }
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Modèle_Factures");
    XLSX.writeFile(wb, "GKS_Modele_Import_Factures.xlsx");
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    try {
      const data = await file.arrayBuffer();
      const workbook = XLSX.read(data);
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      const factures = XLSX.utils.sheet_to_json(worksheet);

      if (factures.length === 0) {
        showToast("Le fichier est vide.", "error");
        setLoading(false);
        return;
      }

      const res = await apiFetch("/api/invoices/bulk-create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          factures,
          agent_nom: activeBOAgent?.nom || "Back-Office",
          agent_role: "Back-Office"
        })
      });

      if (res.ok) {
        const result = await res.json();
        showToast(`${result.count} factures importées avec succès !`, "success");
        await fetchData();
        setActiveTab("dashboard");
      } else {
        let errMessage = "Erreur lors de l'import";
        try {
          const err = await res.json();
          errMessage = err.error || errMessage;
        } catch(e) {
          errMessage = `Erreur HTTP ${res.status}: ${res.statusText}`;
        }
        showToast(errMessage, "error");
      }
    } catch (error) {
      console.error(error);
      showToast("Erreur lors de la lecture du fichier Excel", "error");
    } finally {
      setLoading(false);
      // Reset input
      if (e.target) e.target.value = '';
    }
  };

  // Exporter en CSV (Excel friendly)
  const exportToCSV = () => {
    if (invoices.length === 0) return;

    // Entêtes CSV
    const headers = [
      "ID Facture", "Nom Client", "Numéro d'Appel Client", "Adresse", "Période",
      "Zone", "Agent Terrain", "Statut Distribution", "Date de Distribution",
      "Commentaire Terrain", "Statut Correction BO", "Nouvelle Adresse BO"
    ];

    const rows = invoices.map(f => {
      const zoneName = zones.find(z => z.id === f.zone_id)?.nom || f.zone_id;
      const agentName = users.find(u => u.id === f.agent_terrain_id)?.nom || "Non assigné";
      return [
        f.id,
        f.nom_client,
        f.numero_appel,
        [f.quartier, f.rue_porte].filter(Boolean).join(" - "),
        f.periode_facture || "",
        zoneName,
        agentName,
        f.statut_distribution,
        f.date_distribution ? new Date(f.date_distribution).toLocaleString() : "N/A",
        f.commentaire_terrain || "",
        f.statut_correction_bo,
        f.nouvelle_adresse_bo || ""
      ];
    });

    const csvContent = "\uFEFF" + [
      headers.join(";"),
      ...rows.map(e => e.map(val => `"${String(val).replace(/"/g, '""')}"`).join(";"))
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `gks_distribution_rapport_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast("Rapport Excel/CSV téléchargé !", "success");
  };

  // Filtrer les factures pour l'affichage tableau Manager
  const filteredInvoices = useMemo(() => {
    return effectiveInvoices.filter(f => {
      const adresseComplete = [f.quartier, f.rue_porte].filter(Boolean).join(" - ");
      const matchSearch =
        f.nom_client.toLowerCase().includes(searchTerm.toLowerCase()) ||
        f.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
        adresseComplete.toLowerCase().includes(searchTerm.toLowerCase()) ||
        f.numero_appel.toLowerCase().includes(searchTerm.toLowerCase());

      const matchZone = filterZone === "all" || f.zone_id === filterZone;
      const matchStatus = filterStatus === "all" || f.statut_distribution === filterStatus;

      return matchSearch && matchZone && matchStatus;
    });
  }, [effectiveInvoices, searchTerm, filterZone, filterStatus]);

  // Récupérer l'utilisateur connecté actuellement
  const activeAgent = useMemo(() => {
    return users.find(u => u.id === currentUser?.id) || currentUser;
  }, [users, selectedAgentId]);

  const activeBOAgent = useMemo(() => {
    return users.find(u => u.id === currentUser?.id) || currentUser;
  }, [users, selectedBOAgentId]);

  // Factures pour l'agent de terrain connecté (dans sa zone)
  const terrainInvoices = useMemo(() => {
    if (!activeAgent) return [];
    return effectiveInvoices.filter(
      f => f.zone_id === activeAgent.zone_id
    );
  }, [effectiveInvoices, activeAgent]);

  // Indicateurs clés pour l'agent de terrain connecté (Synthèse Agent)
  const agentDailyInvoices = useMemo(() => {
    const todayStr = new Date().toISOString().split("T")[0];
    const todayInvs = terrainInvoices.filter(
      f => f.date_creation.startsWith(todayStr) || (f.date_distribution && f.date_distribution.startsWith(todayStr))
    );
    if (todayInvs.length > 0) return todayInvs.length;

    if (terrainInvoices.length === 0) return 0;
    const dates = terrainInvoices.map(f => f.date_creation.split("T")[0]);
    const maxDate = dates.reduce((max, d) => (d > max ? d : max), dates[0]);
    return terrainInvoices.filter(f => f.date_creation.startsWith(maxDate)).length;
  }, [terrainInvoices]);

  const agentSuccessRate = useMemo(() => {
    const total = terrainInvoices.length;
    if (total === 0) return 0;
    const distributed = terrainInvoices.filter(f => f.statut_distribution === "Distribué").length;
    return Math.round((distributed / total) * 100);
  }, [terrainInvoices]);

  const agentPendingAnomalies = useMemo(() => {
    return terrainInvoices.filter(
      f =>
        f.statut_distribution !== "A Livrer" &&
        f.statut_distribution !== "Distribué" &&
        (f.statut_correction_bo === "A Traiter" || f.statut_correction_bo === "En Cours")
    ).length;
  }, [terrainInvoices]);

  // Filtrer les factures du terrain par quartier et par statut
  const filteredTerrainInvoices = useMemo(() => {
    return terrainInvoices.filter(f => {
      const matchQuartier = selectedTerrainQuartier === "all" || f.quartier === selectedTerrainQuartier;
      const matchStatus = selectedTerrainStatusFilter === "all" ||
        (selectedTerrainStatusFilter === "a_livrer" && f.statut_distribution === "A Livrer") ||
        (selectedTerrainStatusFilter === "livre" && f.statut_distribution === "Distribué") ||
        (selectedTerrainStatusFilter === "non_livre" && f.statut_distribution !== "A Livrer" && f.statut_distribution !== "Distribué");
      return matchQuartier && matchStatus;
    });
  }, [terrainInvoices, selectedTerrainQuartier, selectedTerrainStatusFilter]);

  // Factures pour le Back-Office (toutes les factures non distribuées)
  const backofficeInvoices = useMemo(() => {
    return effectiveInvoices.filter(
      f => f.statut_distribution !== "Distribué" && f.statut_distribution !== "A Livrer"
    );
  }, [effectiveInvoices]);

  // Obtenir les classes de couleurs pour les badges
  const getStatusBadgeClass = (statut: string) => {
    switch (statut) {
      case "Distribué":
        return "bg-emerald-50 text-emerald-800 border-emerald-600";
      case "A Livrer":
        return "bg-sky-50 text-sky-800 border-sky-600";
      case "Absent":
        return "bg-amber-50 text-amber-800 border-amber-600";
      case "Adresse Incomplète":
      case "Adresse Introuvable":
        return "bg-indigo-50 text-indigo-800 border-indigo-600";
      case "Déménagement":
      case "Client Inconnu":
        return "bg-rose-50 text-rose-800 border-rose-600";
      case "Refus":
        return "bg-red-50 text-red-800 border-red-600";
      default:
        return "bg-zinc-50 text-zinc-800 border-zinc-600";
    }
  };

  const getBOStatusBadgeClass = (statut: string) => {
    switch (statut) {
      case "A Traiter":
        return "bg-rose-50 text-rose-800 border-rose-600";
      case "En Cours":
        return "bg-amber-50 text-amber-800 border-amber-600";
      case "Corrigé":
        return "bg-emerald-50 text-emerald-800 border-emerald-600";
      case "Retour Définitif":
        return "bg-zinc-100 text-zinc-800 border-zinc-600";
      default:
        return "bg-zinc-50 text-zinc-800 border-zinc-600";
    }
  };

  // Calculer le pourcentage de distribution pour l'agent sélectionné dans son détail
  const selectedAgentInvoices = useMemo(() => {
    if (!selectedAgentDetail) return [];
    return effectiveInvoices.filter(f => f.agent_terrain_id === selectedAgentDetail.id);
  }, [effectiveInvoices, selectedAgentDetail]);

  const computedStatsAgents = useMemo(() => {
    return users.filter(u => u.role === "Terrain").map(agent => {
      const facAgent = invoices.filter(f => {
        if (f.agent_terrain_id !== agent.id) return false;
        const d = new Date(f.date_creation);
        return d.getMonth() === agentPerfMonth && d.getFullYear() === agentPerfYear;
      });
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
  }, [users, invoices, agentPerfMonth, agentPerfYear]);

  if (!token) {
    return <Login onLogin={(t, u) => { localStorage.setItem("token", t); localStorage.setItem("user", JSON.stringify(u)); setToken(t); setCurrentUser(u); }} />;
  }

  return (
    <div className="min-h-screen bg-[#E4E3E0] text-[#141414] flex flex-col font-sans antialiased selection:bg-[#141414] selection:text-white">
      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-5 right-5 z-50 flex items-center gap-3 px-4 py-3 rounded-none border-2 border-[#141414] shadow-[4px_4px_0px_#141414] bg-white max-w-sm">
          {toast.type === "success" ? (
            <div className="w-2.5 h-2.5 rounded-none bg-emerald-500" />
          ) : toast.type === "error" ? (
            <div className="w-2.5 h-2.5 rounded-none bg-rose-500" />
          ) : (
            <div className="w-2.5 h-2.5 rounded-none bg-orange-500" />
          )}
          <span className="text-xs font-mono font-bold text-[#141414]">{toast.message}</span>
        </div>
      )}

      {/* Header */}
      <header className="h-16 bg-white border-b-2 border-[#141414] px-4 sm:px-6 lg:px-8 flex items-center justify-between shrink-0 sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <div className="bg-[#141414] p-1.5 rounded-none border border-[#141414]">
            <FileText className="w-5 h-5 text-orange-500" />
          </div>
          <div>
            <h1 className="text-sm font-bold uppercase tracking-wider text-[#141414] flex items-center gap-2">
              GKS LOGISTICS
              <span className="bg-[#141414] text-orange-500 text-[9px] px-1.5 py-0.5 rounded-none font-mono uppercase tracking-widest">
                v2.4.0-STABLE
              </span>
            </h1>
            <p className="text-[10px] text-zinc-500 font-mono">MOOV AFRICA MALITEL — LAST-MILE MVP</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <button
            onClick={fetchData}
            className="p-1.5 text-[#141414] hover:bg-zinc-100 rounded-none border border-[#141414] transition-colors"
            title="Rafraîchir les données"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-orange-500" : ""}`} />
          </button>

          <div className="h-8 w-px bg-zinc-300" />

          <div className="flex items-center gap-2 sm:gap-4">
            {/* Indicateur de file de synchronisation */}
            {offlineQueue.length > 0 && (
              <button
                onClick={() => syncOfflineUpdates()}
                disabled={syncing || !effectiveOnline}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-[9px] font-mono font-extrabold border uppercase transition-colors ${
                  effectiveOnline 
                    ? "bg-amber-100 hover:bg-amber-200 text-amber-800 border-amber-600" 
                    : "bg-zinc-200 text-zinc-500 border-zinc-400 cursor-not-allowed"
                }`}
                title={effectiveOnline ? "Cliquez pour synchroniser maintenant" : "Réglez la connexion pour synchroniser"}
              >
                <RefreshCw className={`w-3 h-3 ${syncing ? "animate-spin" : ""}`} />
                {offlineQueue.length} EN ATTENTE
              </button>
            )}

            {/* Sélecteur de simulation de réseau */}
            <button
              onClick={() => setForceOfflineSimulation(!forceOfflineSimulation)}
              className={`px-2 py-1 text-[9px] font-mono font-extrabold border transition-colors ${
                forceOfflineSimulation
                  ? "bg-rose-100 hover:bg-rose-200 text-rose-800 border-rose-600"
                  : "bg-zinc-100 hover:bg-zinc-200 text-zinc-700 border-zinc-400"
              }`}
              title="Permet de couper artificiellement le réseau pour tester le mode hors-ligne"
            >
              {forceOfflineSimulation ? "🔌 HORS-LIGNE" : "⚡ SIMULER HORS-LIGNE"}
            </button>

            {/* Statut Système Réel */}
            <div className="hidden md:flex flex-col text-right">
              <span className="text-[9px] font-mono uppercase opacity-50">CONNEXION</span>
              {effectiveOnline ? (
                <span className="text-[10px] text-emerald-600 flex items-center gap-1 justify-end font-mono font-bold">
                  <span className="w-1.5 h-1.5 rounded-none bg-emerald-500 animate-pulse" />
                  EN LIGNE
                </span>
              ) : (
                <span className="text-[10px] text-rose-600 flex items-center gap-1 justify-end font-mono font-bold">
                  <span className="w-1.5 h-1.5 rounded-none bg-rose-500 animate-pulse" />
                  HORS-LIGNE
                </span>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 max-w-7xl w-full mx-auto flex flex-col md:flex-row p-4 sm:p-6 lg:p-8 gap-6">
        {/* Sidebar Navigation */}
        <aside className="w-full md:w-64 shrink-0 flex flex-col gap-4 font-mono">
          <div className="bg-[#141414] text-white rounded-none border border-[#141414] shadow-[4px_4px_0px_#141414] flex flex-col overflow-hidden">
            <div className="p-4 border-b border-zinc-800 bg-zinc-950">
              <div className="text-[10px] font-mono opacity-50 uppercase tracking-widest mb-1">Système GKS</div>
              <div className="text-base font-bold tracking-tight">LOGISTICS</div>
              <div className="text-[9px] text-orange-500 font-mono">v2.4.0-STABLE</div>
            </div>
            <nav className="flex flex-col py-2">
              {(currentUser?.role === 'Manager' || currentUser?.role === 'Back-Office') && (
              <button
                onClick={() => setActiveTab("dashboard")}
                className={`w-full flex items-center gap-3 px-4 py-3 text-left text-xs font-semibold transition-all ${
                  activeTab === "dashboard"
                    ? "bg-zinc-800 text-white border-l-4 border-orange-500"
                    : "text-zinc-400 hover:text-white hover:bg-zinc-900 border-l-4 border-transparent"
                }`}
              >
                <div className={`w-1.5 h-1.5 rounded-none ${activeTab === 'dashboard' ? 'bg-orange-500' : 'bg-zinc-600'}`}></div>
                <span>Tableau de Bord</span>
              </button>
              )}

              {(currentUser?.role === 'Manager') && (
              <button
                onClick={() => setActiveTab("agents")}
                className={`w-full flex items-center gap-3 px-4 py-3 text-left text-xs font-semibold transition-all ${
                  activeTab === "agents"
                    ? "bg-zinc-800 text-white border-l-4 border-orange-500"
                    : "text-zinc-400 hover:text-white hover:bg-zinc-900 border-l-4 border-transparent"
                }`}
              >
                <div className={`w-1.5 h-1.5 rounded-none ${activeTab === 'agents' ? 'bg-orange-500' : 'bg-zinc-600'}`}></div>
                <span>Performance Agents</span>
              </button>
              )}

              {(currentUser?.role === 'Manager' || currentUser?.role === 'Terrain') && (
              <button
                onClick={() => setActiveTab("terrain")}
                className={`w-full flex items-center justify-between px-4 py-3 text-left text-xs font-semibold transition-all ${
                  activeTab === "terrain"
                    ? "bg-zinc-800 text-white border-l-4 border-orange-500"
                    : "text-zinc-400 hover:text-white hover:bg-zinc-900 border-l-4 border-transparent"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-1.5 h-1.5 rounded-none ${activeTab === 'terrain' ? 'bg-orange-500' : 'bg-zinc-600'}`}></div>
                  <span>Distribution Terrain</span>
                </div>
                {terrainInvoices.length > 0 && (
                  <span className="bg-orange-500 text-white text-[9px] font-mono font-bold px-1.5 py-0.5">
                    {terrainInvoices.length}
                  </span>
                )}
              </button>
              )}
              {(currentUser?.role === 'Manager' || currentUser?.role === 'Back-Office') && (
              <button
                onClick={() => setActiveTab("backoffice")}
                className={`w-full flex items-center justify-between px-4 py-3 text-left text-xs font-semibold transition-all ${
                  activeTab === "backoffice"
                    ? "bg-zinc-800 text-white border-l-4 border-orange-500"
                    : "text-zinc-400 hover:text-white hover:bg-zinc-900 border-l-4 border-transparent"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-1.5 h-1.5 rounded-none ${activeTab === 'backoffice' ? 'bg-orange-500' : 'bg-zinc-600'}`}></div>
                  <span>Back-Office (Correction)</span>
                </div>
                {backofficeInvoices.length > 0 && (
                  <span className="bg-rose-600 text-white text-[9px] font-mono font-bold px-1.5 py-0.5">
                    {backofficeInvoices.filter(f => f.statut_correction_bo === "A Traiter").length}
                  </span>
                )}
              </button>
              )}
            </nav>
            <div className="p-4 border-t border-zinc-800 bg-zinc-950">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-none bg-orange-500 text-[#141414] flex items-center justify-center font-bold text-xs">
                  AD
                </div>
                <div className="overflow-hidden">
                  <div className="text-xs font-bold truncate text-white">Admin Malitel</div>
                  <div className="text-[9px] opacity-50 truncate italic">Bamako HQ</div>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-none border border-[#141414] p-4 shadow-[4px_4px_0px_#141414]">
            <h2 className="text-[10px] font-mono text-[#141414] opacity-50 uppercase tracking-widest mb-3">Données de Test</h2>
            <div className="flex flex-col gap-2 font-mono">
              {(currentUser?.role === 'Manager' || currentUser?.role === 'Back-Office') && (
              <button
                onClick={() => setActiveTab("new-invoice")}
                className={`w-full flex items-center justify-center gap-2 py-2 rounded-none text-xs font-bold transition-all border border-[#141414] ${
                  activeTab === "new-invoice" ? "bg-[#141414] text-white" : "bg-orange-50 hover:bg-orange-100 text-[#141414]"
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                Saisir / Importer
              </button>
              )}
              {(currentUser?.role === 'Manager') && (
              <button
                onClick={() => setActiveTab("admin")}
                className={`w-full flex items-center justify-center gap-2 py-2 rounded-none text-xs font-bold transition-all border border-[#141414] ${
                  activeTab === "admin" ? "bg-[#141414] text-white" : "bg-zinc-100 hover:bg-zinc-200 text-[#141414]"
                }`}
              >
                <Database className="w-3.5 h-3.5" />
                Gérer la Base
              </button>
              )}
            </div>
          </div>

          <div className="bg-[#141414] text-white rounded-none border border-[#141414] p-4 text-[11px] font-mono shadow-[4px_4px_0px_#141414]">
            <h3 className="font-bold text-orange-500 flex items-center gap-1.5 mb-1.5">
              <Info className="w-3.5 h-3.5" />
              FONCTIONNEMENT MVP
            </h3>
            <p className="text-zinc-400 leading-relaxed">
              Ce prototype simule un système de distribution en temps réel. Les actions sur la vue Terrain ou Back-Office affectent immédiatement les indicateurs.
            </p>
          </div>
        </aside>

        {/* Workspace Panels */}
        <main className="flex-1 flex flex-col gap-6 min-w-0">
          {error && (
            <div className="bg-rose-50 border-2 border-[#141414] text-rose-900 p-4 rounded-none flex items-start gap-3 shadow-[4px_4px_0px_#141414]">
              <AlertTriangle className="w-5 h-5 shrink-0 text-rose-600 mt-0.5" />
              <div>
                <p className="text-xs font-bold uppercase tracking-wide font-mono">ERREUR DE CHARGEMENT DU SYSTÈME</p>
                <p className="text-xs text-rose-700 mt-1">{error}</p>
              </div>
            </div>
          )}

          {/* LOADING STATE */}
          {loading && !stats && (
            <div className="flex-1 bg-white rounded-none border border-[#141414] p-12 flex flex-col items-center justify-center gap-4 shadow-[4px_4px_0px_#141414]">
              <RefreshCw className="w-8 h-8 text-orange-500 animate-spin" />
              <p className="text-xs text-zinc-600 font-mono font-bold uppercase">INITIALISATION DU FLUX LOGISTIQUE DE BAMAKO...</p>
            </div>
          )}

          {/* TAB 1: DASHBOARD MANAGER */}
          {!loading && stats && activeTab === "dashboard" && (
            <div className="flex flex-col gap-6 animate-fade-in">
              
              {/* Period Selector */}
              <div className="bg-white p-4 rounded-none border border-[#141414] shadow-[4px_4px_0px_#141414] flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[#141414] uppercase tracking-wider">Période de Facturation</h3>
                  <p className="text-[10px] text-zinc-500 font-mono mt-0.5">Filtrer les données du tableau de bord</p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    className="border border-[#141414] bg-zinc-50 text-xs font-bold p-2 outline-none"
                    value={selectedPeriod}
                    onChange={(e) => setSelectedPeriod(e.target.value)}
                  >
                    <option value="all">Toutes les périodes</option>
                    {availablePeriods.map(p => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* KPIs Summary Grid */}

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-5 rounded-none border border-[#141414] shadow-[4px_4px_0px_#141414]">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-bold text-zinc-400 uppercase tracking-widest">TOTAL FACTURES</span>
                    <div className="bg-zinc-100 p-1 rounded-none border border-[#141414]">
                      <FileText className="w-3.5 h-3.5 text-[#141414]" />
                    </div>
                  </div>
                  <p className="text-2xl font-extrabold text-[#141414] mt-2 font-mono">
                    {stats.summary.total}
                  </p>
                  <p className="text-[9px] text-zinc-400 font-mono mt-1 flex items-center gap-1">
                    Initialement importées
                  </p>
                </div>

                <div className="bg-white p-5 rounded-none border border-[#141414] shadow-[4px_4px_0px_#141414]">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-bold text-zinc-400 uppercase tracking-widest">TAUX SUCCÈS</span>
                    <div className="bg-emerald-50 p-1 rounded-none border border-[#141414]">
                      <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                    </div>
                  </div>
                  <p className="text-2xl font-extrabold text-emerald-600 mt-2 font-mono">
                    {stats.summary.tauxSucces}%
                  </p>
                  <div className="w-full bg-zinc-100 h-2 rounded-none border border-[#141414] mt-2 overflow-hidden">
                    <div
                      className="bg-emerald-500 h-full rounded-none transition-all duration-1000"
                      style={{ width: `${stats.summary.tauxSucces}%` }}
                    />
                  </div>
                  <p className="text-[9px] text-zinc-400 font-mono mt-1.5">{stats.summary.distribuees} distribuées</p>
                </div>

                <div className="bg-white p-5 rounded-none border border-[#141414] shadow-[4px_4px_0px_#141414]">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-bold text-zinc-400 uppercase tracking-widest">TOTAL RETOURS</span>
                    <div className="bg-rose-50 p-1 rounded-none border border-[#141414]">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                    </div>
                  </div>
                  <p className="text-2xl font-extrabold text-rose-600 mt-2 font-mono">
                    {stats.summary.retours}
                  </p>
                  <p className="text-[9px] text-zinc-400 font-mono mt-1">
                    {Math.round((stats.summary.retours / stats.summary.total) * 100 || 0)}% non-distribuées
                  </p>
                </div>

                <div className="bg-white p-5 rounded-none border border-[#141414] shadow-[4px_4px_0px_#141414]">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-bold text-zinc-400 uppercase tracking-widest">CORRIGÉES BO</span>
                    <div className="bg-orange-50 p-1 rounded-none border border-[#141414]">
                      <Phone className="w-3.5 h-3.5 text-orange-600" />
                    </div>
                  </div>
                  <p className="text-2xl font-extrabold text-orange-600 mt-2 font-mono">
                    {stats.summary.corrigeesBO}
                  </p>
                  <p className="text-[9px] text-zinc-400 font-mono mt-1">
                    Réaffectées terrain
                  </p>
                </div>
              </div>

              {/* Charts Section */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Horizontal Bar Chart (Distribution rate per zone) */}
                <div className="bg-white p-5 rounded-none border border-[#141414] shadow-[4px_4px_0px_#141414] lg:col-span-6 flex flex-col">
                  <h3 className="text-xs font-bold text-zinc-800 uppercase tracking-wider mb-4 flex items-center gap-2 font-mono">
                    <MapPin className="w-4 h-4 text-orange-500" />
                    TAUX DE DISTRIBUTION PAR ZONE
                  </h3>
                  <div className="flex-1 flex flex-col gap-4">
                    {stats.statsZones.map((z, idx) => (
                      <div key={z.zone_id} className="text-xs">
                        <div className="flex justify-between font-semibold text-slate-700 mb-1">
                          <span>{z.nom}</span>
                          <span className="font-mono text-slate-500">{z.distribuees}/{z.total} ({z.taux_succes}%)</span>
                        </div>
                        <div className="w-full bg-slate-100 h-3 rounded-full overflow-hidden flex">
                          <div
                            className={`h-full rounded-full transition-all duration-700 ${
                              z.taux_succes > 60
                                ? "bg-emerald-500"
                                : z.taux_succes > 30
                                ? "bg-amber-500"
                                : "bg-rose-500"
                            }`}
                            style={{ width: `${z.taux_succes}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="bg-white p-5 rounded-none border border-[#141414] shadow-[4px_4px_0px_#141414] lg:col-span-6 flex flex-col justify-between">
                  <div>
                    <h3 className="text-xs font-bold text-zinc-800 uppercase tracking-wider mb-4 flex items-center gap-2 font-mono">
                      <PieChart className="w-4 h-4 text-rose-500" />
                      MOTIFS DE NON-DISTRIBUTION (TERRAIN)
                    </h3>
                    {Object.keys(stats.motifsRepart).length === 0 ? (
                      <div className="text-zinc-400 text-center py-10 font-mono text-xs">
                        Aucun échec de livraison enregistré actuellement !
                      </div>
                    ) : (
                      <div className="flex flex-col gap-3">
                        {Object.entries(stats.motifsRepart).map(([motif, count], idx) => {
                          const countNum = count as number;
                          const totalRetours = stats.summary.retours || 1;
                          const pct = Math.round((countNum / totalRetours) * 100);
                          return (
                            <div key={motif} className="flex items-center gap-3 text-xs">
                              <span className="font-semibold text-zinc-700 w-32 truncate font-mono">{motif}</span>
                              <div className="flex-1 bg-zinc-100 h-2.5 rounded-none border border-[#141414] overflow-hidden">
                                <div
                                  className="bg-rose-500 h-full rounded-none"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span className="w-12 text-right font-mono text-zinc-500 font-bold">
                                {countNum} ({pct}%)
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 pt-4 border-t border-[#141414] bg-zinc-50 p-3 rounded-none text-2xs text-zinc-600 flex gap-2 font-mono border-dashed">
                    <Info className="w-4 h-4 text-orange-500 shrink-0" />
                    <span>Ces motifs indiquent les pannes logistiques à Bamako. Le Back-Office appelle ces clients pour obtenir une adresse alternative valide.</span>
                  </div>
                </div>
              </div>

              {/* Line Chart: Daily Distributions */}
              <div className="bg-white p-5 rounded-none border border-[#141414] shadow-[4px_4px_0px_#141414]">
                <h3 className="text-xs font-bold text-zinc-800 uppercase tracking-wider mb-4 flex items-center gap-2 font-mono">
                  <Calendar className="w-4 h-4 text-orange-500" />
                  COURBE D'ACTIVITÉ : VOLUME DE FACTURES LIVRÉES (6 DERNIERS JOURS)
                </h3>
                <div className="relative h-48 w-full mt-6">
                  {/* Custom SVG Line Chart */}
                  <svg className="w-full h-full" viewBox="0 0 600 150" preserveAspectRatio="none">
                    <defs>
                      <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#f97316" stopOpacity="0.25"/>
                        <stop offset="100%" stopColor="#f97316" stopOpacity="0"/>
                      </linearGradient>
                    </defs>
                    {/* Grid lines */}
                    <line x1="0" y1="20" x2="600" y2="20" stroke="#e4e3e0" strokeWidth="1" />
                    <line x1="0" y1="60" x2="600" y2="60" stroke="#e4e3e0" strokeWidth="1" />
                    <line x1="0" y1="100" x2="600" y2="100" stroke="#e4e3e0" strokeWidth="1" />
                    <line x1="0" y1="140" x2="600" y2="140" stroke="#141414" strokeWidth="1.5" />

                    {/* Generate path points dynamically */}
                    {(() => {
                      const maxVal = Math.max(...stats.evolutionJournaliere.map(d => d.count), 5);
                      const points = stats.evolutionJournaliere.map((d, i) => {
                        const x = (i / (stats.evolutionJournaliere.length - 1)) * 580 + 10;
                        const y = 140 - (d.count / maxVal) * 110;
                        return { x, y };
                      });

                      const pathD = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
                      const areaD = `${pathD} L ${points[points.length - 1].x} 140 L ${points[0].x} 140 Z`;

                      return (
                        <>
                          <path d={areaD} fill="url(#chartGrad)" />
                          <path d={pathD} fill="none" stroke="#f97316" strokeWidth="2.5" strokeLinecap="square" />
                          {points.map((p, i) => (
                            <g key={i} className="group cursor-pointer">
                              <rect x={p.x - 3} y={p.y - 3} width="6" height="6" fill="#141414" stroke="#f97316" strokeWidth="2" />
                            </g>
                          ))}
                        </>
                      );
                    })()}
                  </svg>
                  {/* Axis labels */}
                  <div className="flex justify-between text-4xs font-mono text-zinc-500 mt-2 px-2">
                    {stats.evolutionJournaliere.map(d => (
                      <span key={d.date} className="block text-center">{d.date}</span>
                    ))}
                  </div>
                </div>
              </div>

              {/* SECTION RAPPORT MENSUEL DE DISTRIBUTION (MALITEL) */}
              <div className="bg-white rounded-none border border-[#141414] shadow-[4px_4px_0px_#141414] p-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-zinc-100 mb-5">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 bg-orange-50 text-orange-500 border border-orange-500 rounded-none">
                      <Printer className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-mono font-bold text-xs uppercase text-zinc-950">GÉNÉRATEUR DE RAPPORT MENSUEL (MALITEL)</h3>
                      <p className="text-[10px] text-zinc-500 font-mono mt-0.5">Édition automatique de rapports périodiques de fin de distribution.</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 font-mono">
                    <select
                      value={reportMonth}
                      onChange={(e) => setReportMonth(Number(e.target.value))}
                      className="bg-white border border-[#141414] rounded-none px-2 py-1.5 text-xs font-bold focus:ring-1 focus:ring-orange-500 outline-none"
                    >
                      {["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"].map((name, idx) => (
                        <option key={idx} value={idx}>{name}</option>
                      ))}
                    </select>
                    <select
                      value={reportYear}
                      onChange={(e) => setReportYear(Number(e.target.value))}
                      className="bg-white border border-[#141414] rounded-none px-2 py-1.5 text-xs font-bold focus:ring-1 focus:ring-orange-500 outline-none"
                    >
                      <option value={2026}>2026</option>
                      <option value={2025}>2025</option>
                    </select>

                    <button
                      onClick={() => handleExportMonthlyReport(reportMonth, reportYear)}
                      className="bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold px-4 py-1.5 rounded-none border border-[#141414] shadow-[2px_2px_0px_#141414] transition-all uppercase flex items-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Générer PDF
                    </button>
                  </div>
                </div>

                {/* Monthly Stats Summary for Selected Month */}
                {(() => {
                  const isSameMonth = (dateStr: string) => {
                    if (!dateStr) return false;
                    const d = new Date(dateStr);
                    return d.getMonth() === reportMonth && d.getFullYear() === reportYear;
                  };

                  const periodInvoices = invoices.filter(f => isSameMonth(f.date_creation));
                  const totalCount = periodInvoices.length;
                  const deliveredCount = periodInvoices.filter(f => f.statut_distribution === "Distribué").length;
                  const pendingCount = periodInvoices.filter(f => f.statut_distribution === "A Livrer").length;
                  const returnedCount = totalCount - deliveredCount - pendingCount;
                  const successRate = totalCount > 0 ? Math.round((deliveredCount / totalCount) * 100) : 0;
                  const correctionsBOCount = periodInvoices.filter(f => f.statut_correction_bo === "Corrigé").length;

                  if (totalCount === 0) {
                    return (
                      <div className="text-center py-6 bg-zinc-50 border border-dashed border-zinc-200">
                        <p className="text-xs font-mono text-zinc-500">Aucune facture enregistrée ou importée pour la période sélectionnée.</p>
                        <p className="text-[10px] font-mono text-zinc-400 mt-1">Choisissez une autre période (p. ex. Juillet 2026) pour prévisualiser et exporter.</p>
                      </div>
                    );
                  }

                  return (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                      {/* Left: KPIs and summary bar */}
                      <div className="lg:col-span-4 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-zinc-100 pb-4 lg:pb-0 lg:pr-5">
                        <div>
                          <span className="text-[9px] font-mono font-bold text-zinc-400 uppercase tracking-widest">INDICES DE RÉUSSITE GLOBALE</span>
                          <div className="flex items-baseline gap-2 mt-1">
                            <span className="text-3xl font-extrabold font-mono text-zinc-950">{successRate}%</span>
                            <span className="text-xs font-mono text-zinc-500 font-semibold">Taux de livraison</span>
                          </div>

                          {/* Success progress bar */}
                          <div className="w-full bg-zinc-100 h-3 rounded-none border border-[#141414] mt-2.5 overflow-hidden flex">
                            <div
                              className="bg-emerald-500 h-full rounded-none transition-all duration-1000"
                              style={{ width: `${successRate}%` }}
                            />
                            <div
                              className="bg-orange-400 h-full rounded-none transition-all duration-1000"
                              style={{ width: `${totalCount > 0 ? (pendingCount / totalCount) * 100 : 0}%` }}
                            />
                            <div
                              className="bg-rose-500 h-full rounded-none transition-all duration-1000"
                              style={{ width: `${totalCount > 0 ? (returnedCount / totalCount) * 100 : 0}%` }}
                            />
                          </div>

                          <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2.5 font-mono text-[9px] font-bold">
                            <span className="flex items-center gap-1 text-emerald-600">
                              <span className="w-1.5 h-1.5 bg-emerald-500 inline-block" />
                              Livrées ({deliveredCount})
                            </span>
                            <span className="flex items-center gap-1 text-orange-500">
                              <span className="w-1.5 h-1.5 bg-orange-400 inline-block" />
                              En cours ({pendingCount})
                            </span>
                            <span className="flex items-center gap-1 text-rose-600">
                              <span className="w-1.5 h-1.5 bg-rose-500 inline-block" />
                              Anomalies ({returnedCount})
                            </span>
                          </div>
                        </div>

                        <div className="mt-4 pt-4 border-t border-zinc-100">
                          <p className="text-[10px] font-mono text-zinc-500 leading-relaxed">
                            Ce rapport compile la performance logistique transmise à Malitel. Le volume total est de <strong className="text-zinc-900">{totalCount} plis</strong>.
                          </p>
                          <div className="bg-orange-50 p-2 border border-orange-200 rounded-none text-[9px] font-mono text-orange-800 mt-2 flex items-center gap-1.5">
                            <Info className="w-3.5 h-3.5 shrink-0" />
                            <span>Contient {correctionsBOCount} corrections d'adresses Back-Office résolues.</span>
                          </div>
                        </div>
                      </div>

                      {/* Right: Zones list for selected month */}
                      <div className="lg:col-span-8">
                        <span className="text-[9px] font-mono font-bold text-zinc-400 uppercase tracking-widest block mb-2">RÉPARTITION ET SUCCÈS PAR ZONE DE DISTRIBUTION</span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          {zones.map(z => {
                            const zonePeriodInvoices = periodInvoices.filter(f => f.zone_id === z.id);
                            const zTotal = zonePeriodInvoices.length;
                            const zDelivered = zonePeriodInvoices.filter(f => f.statut_distribution === "Distribué").length;
                            const zSuccessRate = zTotal > 0 ? Math.round((zDelivered / zTotal) * 100) : 0;

                            return (
                              <div key={z.id} className="border border-zinc-100 p-2.5 bg-zinc-50 flex flex-col justify-between">
                                <div className="flex items-start justify-between gap-2">
                                  <span className="text-xs font-bold text-zinc-800 truncate" title={z.nom}>
                                    {z.nom.split(" - ")[0] || z.nom}
                                  </span>
                                  <span className="font-mono text-xs font-bold text-zinc-950 bg-zinc-200 px-1.5 py-0.5">
                                    {zSuccessRate}%
                                  </span>
                                </div>
                                <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500 mt-2 border-t border-zinc-200/50 pt-1.5">
                                  <span>Total : <strong className="text-zinc-700">{zTotal}</strong></span>
                                  <span>Livrées : <strong className="text-emerald-600">{zDelivered}</strong></span>
                                  <span>Retours : <strong className="text-rose-600">{zTotal - zDelivered}</strong></span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Raw Invoices details list with interactive table */}
              <div className="bg-white rounded-none border border-[#141414] shadow-[4px_4px_0px_#141414] overflow-hidden">
                <div className="p-5 border-b border-[#141414] flex flex-col md:flex-row md:items-center justify-between gap-4 bg-zinc-50">
                  <div>
                    <h3 className="font-mono font-bold text-xs uppercase text-zinc-950">REGISTRE DES FACTURES DE BAMAKO</h3>
                    <p className="text-[10px] text-zinc-500 font-mono mt-1">Recherche, filtrage multicritère et extraction de rapports.</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      onClick={exportToCSV}
                      className="flex items-center gap-2 bg-[#141414] hover:bg-zinc-800 text-white text-xs font-bold px-4 py-2 rounded-none border border-[#141414] shadow-[2px_2px_0px_#f97316] transition-all font-mono"
                    >
                      <Download className="w-3.5 h-3.5" />
                      EXPORTER CSV/REPLAY
                    </button>
                  </div>
                </div>

                {/* Filters Row */}
                <div className="p-4 bg-white border-b border-[#141414] grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono">
                  <div className="relative">
                    <Search className="absolute left-3 top-2.5 w-3.5 h-3.5 text-zinc-400" />
                    <input
                      type="text"
                      placeholder="Client, ID ou mobile..."
                      className="w-full pl-9 pr-4 py-1.5 bg-white border border-[#141414] rounded-none text-xs font-semibold focus:ring-1 focus:ring-orange-500 outline-none"
                      value={searchTerm}
                      onChange={e => setSearchTerm(e.target.value)}
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="text-[10px] font-bold text-zinc-500 whitespace-nowrap">ZONE :</label>
                    <select
                      className="w-full px-3 py-1.5 bg-white border border-[#141414] rounded-none text-xs font-semibold outline-none focus:ring-1 focus:ring-orange-500"
                      value={filterZone}
                      onChange={e => setFilterZone(e.target.value)}
                    >
                      <option value="all">TOUTES LES ZONES</option>
                      {zones.map(z => (
                        <option key={z.id} value={z.id}>{z.nom.toUpperCase()}</option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="text-[10px] font-bold text-zinc-500 whitespace-nowrap">STATUT :</label>
                    <select
                      className="w-full px-3 py-1.5 bg-white border border-[#141414] rounded-none text-xs font-semibold outline-none focus:ring-1 focus:ring-orange-500"
                      value={filterStatus}
                      onChange={e => setFilterStatus(e.target.value)}
                    >
                      <option value="all">TOUS LES STATUTS</option>
                      <option value="A Livrer">A Livrer</option>
                      <option value="Distribué">Distribué</option>
                      <option value="Absent">Absent</option>
                      <option value="Adresse Incomplète">Adresse Incomplète</option>
                      <option value="Adresse Introuvable">Adresse Introuvable</option>
                      <option value="Déménagement">Déménagement</option>
                      <option value="Client Inconnu">Client Inconnu</option>
                      <option value="Refus">Refus</option>
                    </select>
                  </div>
                </div>

                {/* Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-zinc-50 border-b border-[#141414] text-zinc-700 font-mono font-bold text-[10px] uppercase tracking-wider">
                        <th className="px-5 py-3">ID / CLIENT</th>
                        <th className="px-5 py-3">ZONE DE BAMAKO</th>
                        <th className="px-5 py-3">CONTACT</th>
                        <th className="px-5 py-3">ADRESSE DE LIVRAISON</th>
                        <th className="px-5 py-3">DISTRIBUTION</th>
                        <th className="px-5 py-3">SUIVI BO</th>
                        <th className="px-5 py-3 text-right">ACTIONS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 font-mono">
                      {filteredInvoices.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-5 py-8 text-center text-zinc-400 font-bold font-mono text-xs">
                            AUCUN ENREGISTREMENT TROUVÉ POUR LES FILTRES CONFIGURÉS.
                          </td>
                        </tr>
                      ) : (
                        filteredInvoices.map(f => {
                          const zoneObj = zones.find(z => z.id === f.zone_id);
                          return (
                            <tr key={f.id} className="hover:bg-zinc-50/50 transition-colors bg-white">
                              <td className="px-5 py-3.5">
                                <span className="font-mono text-zinc-400 font-bold text-[11px] block">{f.id}</span>
                                <div className="font-bold text-zinc-900 mt-0.5 text-xs font-sans">{f.nom_client}</div>
                                {f.periode_facture && (
                                  <span className="inline-block mt-1 px-1.5 py-0.5 bg-zinc-100 border border-zinc-200 text-zinc-500 text-[9px] rounded-none font-bold uppercase tracking-wide">
                                    {f.periode_facture}
                                  </span>
                                )}
                              </td>
                              <td className="px-5 py-3.5 font-bold text-zinc-800 text-[11px]">
                                {zoneObj?.nom.split(" (")[0].toUpperCase() || f.zone_id}
                              </td>
                              <td className="px-5 py-3.5 text-[11px] text-zinc-600 font-bold">
                                {f.numero_appel}
                              </td>
                              <td className="px-5 py-3.5 max-w-xs">
                                <div className="truncate text-zinc-700 font-medium font-sans text-xs" title={f.nouvelle_adresse_bo || [f.quartier, f.rue_porte].filter(Boolean).join(" - ")}>
                                  {f.nouvelle_adresse_bo ? (
                                    <span className="text-emerald-800 bg-emerald-50 border border-emerald-500 px-2 py-0.5 rounded-none text-2xs block font-mono font-bold">
                                      CORRIGÉ : {f.nouvelle_adresse_bo}
                                    </span>
                                  ) : (
                                    [f.quartier, f.rue_porte].filter(Boolean).join(" - ")
                                  )}
                                </div>
                              </td>
                              <td className="px-5 py-3.5">
                                <span className={`inline-block px-2 py-0.5 rounded-none text-[9px] font-bold border ${getStatusBadgeClass(f.statut_distribution)}`}>
                                  {f.statut_distribution.toUpperCase()}
                                </span>
                                {f.commentaire_terrain && (
                                  <div className="text-[10px] text-zinc-400 italic mt-1 max-w-xxs truncate font-sans" title={f.commentaire_terrain}>
                                    "{f.commentaire_terrain}"
                                  </div>
                                )}
                              </td>
                              <td className="px-5 py-3.5">
                                <span className={`inline-block px-2 py-0.5 rounded-none text-[9px] font-bold border ${getBOStatusBadgeClass(f.statut_correction_bo)}`}>
                                  {f.statut_correction_bo.toUpperCase()}
                                </span>
                              </td>
                              <td className="px-5 py-3.5 text-right">
                                <button
                                  onClick={() => setSelectedInvoiceHistory(f)}
                                  className="inline-flex items-center gap-1 bg-white hover:bg-[#141414] hover:text-white text-zinc-800 text-[10px] font-bold px-2.5 py-1.5 rounded-none border border-[#141414] transition-all cursor-pointer font-mono uppercase tracking-wider"
                                  title="Consulter l'historique complet"
                                >
                                  <History className="w-3.5 h-3.5 text-orange-500" />
                                  <span>Suivi</span>
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="bg-zinc-50 p-4 border-t border-[#141414] text-[10px] font-mono text-zinc-600 flex justify-between font-bold">
                  <span>AFFICHAGE DE <strong className="text-orange-500">{filteredInvoices.length}</strong> SUR <strong className="text-[#141414]">{invoices.length}</strong> FACTURES</span>
                  <span>BAMAKO, MALI - GKS LOGISTICS</span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: AGENT PERFORMANCE ANALYTICS */}
          {!loading && stats && activeTab === "agents" && (
            <div className="flex flex-col gap-6 animate-fade-in font-mono">
              <div className="bg-white p-5 rounded-none border border-[#141414] shadow-[4px_4px_0px_#141414] flex justify-between items-start">
                <div>
                  <h2 className="text-sm font-extrabold text-zinc-950 flex items-center gap-2 uppercase">
                    <Users className="w-5 h-5 text-orange-500" />
                    PILOTAGE INDIVIDUEL DES AGENTS TERRAIN
                  </h2>
                  <p className="text-2xs text-zinc-500 mt-1">Analyse temps réel de l'itinéraire, taux de distribution et motifs d'échec par livreur.</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest mr-1">Période :</span>
                  <select 
                    value={agentPerfMonth} 
                    onChange={e => setAgentPerfMonth(Number(e.target.value))}
                    className="bg-white border border-[#141414] px-2 py-1.5 text-[10px] font-bold text-[#141414] uppercase tracking-widest outline-none focus:ring-1 focus:ring-orange-500 rounded-none cursor-pointer hover:bg-zinc-50 transition-colors"
                  >
                    {["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"].map((m, i) => (
                      <option key={i} value={i}>{m}</option>
                    ))}
                  </select>
                  <select 
                    value={agentPerfYear} 
                    onChange={e => setAgentPerfYear(Number(e.target.value))}
                    className="bg-white border border-[#141414] px-2 py-1.5 text-[10px] font-bold text-[#141414] uppercase tracking-widest outline-none focus:ring-1 focus:ring-orange-500 rounded-none cursor-pointer hover:bg-zinc-50 transition-colors"
                  >
                    {[2024, 2025, 2026, 2027].map(y => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Grid of 17 Agent Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {computedStatsAgents.map(agent => {
                  const zoneObj = zones.find(z => z.id === agent.zone_id);
                  return (
                    <div
                      key={agent.id}
                      className="bg-white border border-[#141414] rounded-none p-5 shadow-[4px_4px_0px_#141414] hover:shadow-[6px_6px_0px_#f97316] hover:border-[#141414] transition-all cursor-pointer flex flex-col justify-between bg-white"
                      onClick={() => setSelectedAgentDetail(agent)}
                    >
                      <div>
                        <div className="flex items-start justify-between">
                          <div>
                            <h3 className="font-extrabold text-[#141414] text-xs uppercase hover:text-orange-500 transition-colors font-sans">
                              {agent.nom}
                            </h3>
                            <p className="text-[9px] font-bold text-zinc-400 mt-1 uppercase tracking-widest flex items-center gap-1 font-mono">
                              <MapPin className="w-2.5 h-2.5 text-orange-500" />
                              {zoneObj?.nom.split(" (")[0] || "ZONE NON CONFIGURÉE"}
                            </p>
                          </div>

                          <div className={`text-right px-2 py-0.5 rounded-none border border-[#141414] font-mono text-xs font-bold ${
                            agent.taux_succes >= 60 ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"
                          }`}>
                            {agent.taux_succes}%
                          </div>
                        </div>

                        {/* Visual bar */}
                        <div className="w-full bg-zinc-100 h-2.5 rounded-none border border-[#141414] mt-4 overflow-hidden flex">
                          <div
                            className={`h-full rounded-none transition-all duration-700 ${
                              agent.taux_succes >= 60 ? "bg-emerald-500" : "bg-amber-500"
                            }`}
                            style={{ width: `${agent.taux_succes}%` }}
                          />
                        </div>

                        {/* Breakdown Metrics */}
                        <div className="grid grid-cols-3 gap-2 mt-4 text-center">
                          <div className="bg-zinc-50 p-2 rounded-none border border-zinc-200">
                            <span className="text-[8px] font-bold text-zinc-400 uppercase tracking-widest block">Total</span>
                            <span className="text-xs font-bold text-zinc-800 font-mono">{agent.total}</span>
                          </div>
                          <div className="bg-emerald-50/50 p-2 rounded-none border border-emerald-200">
                            <span className="text-[8px] font-bold text-emerald-600 uppercase tracking-widest block">Livrées</span>
                            <span className="text-xs font-bold text-emerald-700 font-mono">{agent.distribuees}</span>
                          </div>
                          <div className="bg-rose-50/50 p-2 rounded-none border border-rose-200">
                            <span className="text-[8px] font-bold text-rose-600 uppercase tracking-widest block">Échecs</span>
                            <span className="text-xs font-bold text-rose-700 font-mono">{agent.non_distribuees}</span>
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-zinc-200 border-dashed flex items-center justify-between text-3xs text-orange-500 font-bold uppercase tracking-wider hover:text-[#141414]">
                        <span>Détails de l'itinéraire</span>
                        <ChevronRight className="w-3 h-3 text-orange-500" />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: VUE TERRAIN (MOBILE INTERFACE) */}
          {!loading && stats && activeTab === "terrain" && (
            <div className="max-w-md mx-auto w-full flex flex-col gap-5 animate-fade-in font-mono">
              <div className="bg-[#141414] text-white rounded-none p-5 border border-[#141414] shadow-[4px_4px_0px_#f97316]">
                <span className="text-[9px] font-mono font-bold text-orange-500 uppercase tracking-widest bg-zinc-950 px-2 py-1 rounded-none border border-zinc-800">
                  SIMULATION TERMINAL MOBILE
                </span>
                <h2 className="text-sm font-bold mt-3 flex items-center gap-2 uppercase">
                  <Map className="w-5 h-5 text-orange-500 shrink-0" />
                  ESPACE TERRAIN GKS
                </h2>
                <p className="text-[10px] text-zinc-400 mt-1 leading-relaxed">Connectez-vous virtuellement sous le nom d'un des 17 agents de Bamako pour réaliser son itinéraire de factures.</p>

                </div>

              {activeAgent && (
                <>
                  {/* COMPOSANT SYNTHÈSE AGENT */}
                  <div className="bg-white border border-[#141414] rounded-none p-4 shadow-[4px_4px_0px_#141414]">
                    <div className="flex items-center gap-1.5 border-b border-zinc-100 pb-2.5 mb-3.5">
                      <TrendingUp className="w-4 h-4 text-orange-500" />
                      <span className="text-[10px] font-mono font-bold text-zinc-900 uppercase tracking-wider">
                        SYNTHÈSE AGENT : {activeAgent.nom.toUpperCase()}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      {/* KPI 1: Factures du jour */}
                      <div className="bg-zinc-50 border border-zinc-200 p-2.5 flex flex-col justify-between hover:bg-orange-50/50 transition-colors">
                        <div className="flex items-center justify-between">
                          <span className="text-[8px] leading-tight font-mono font-bold text-zinc-400 uppercase tracking-wider">FACTURES DU JOUR</span>
                          <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        </div>
                        <div className="mt-2.5 flex items-baseline gap-0.5">
                          <span className="text-lg font-extrabold font-mono text-zinc-900">{agentDailyInvoices}</span>
                          <span className="text-[8px] font-mono font-bold text-zinc-400 uppercase">PLIS</span>
                        </div>
                      </div>

                      {/* KPI 2: Taux de réussite actuel */}
                      <div className="bg-zinc-50 border border-zinc-200 p-2.5 flex flex-col justify-between hover:bg-emerald-50/40 transition-colors">
                        <div className="flex items-center justify-between">
                          <span className="text-[8px] leading-tight font-mono font-bold text-zinc-400 uppercase tracking-wider">REUSSITE ACTUELLE</span>
                          <CheckCircle className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        </div>
                        <div className="mt-2.5 flex items-baseline gap-0.5">
                          <span className="text-lg font-extrabold font-mono text-emerald-600">{agentSuccessRate}%</span>
                        </div>
                      </div>

                      {/* KPI 3: Anomalies en attente */}
                      <div className="bg-zinc-50 border border-zinc-200 p-2.5 flex flex-col justify-between hover:bg-rose-50/40 transition-colors">
                        <div className="flex items-center justify-between">
                          <span className="text-[8px] leading-tight font-mono font-bold text-zinc-400 uppercase tracking-wider">ANOMALIES ATTENTE</span>
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        </div>
                        <div className="mt-2.5 flex items-baseline gap-0.5">
                          <span className="text-lg font-extrabold font-mono text-rose-600">{agentPendingAnomalies}</span>
                          <span className="text-[8px] font-mono font-bold text-rose-400 uppercase">PLIS</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-[#141414] rounded-none p-4 shadow-[4px_4px_0px_#141414]">
                  <div className="flex items-center justify-between border-b border-[#141414] pb-3 border-dashed">
                    <div>
                      <span className="text-4xs text-zinc-400 font-bold uppercase block">ZONE ASSIGNÉE</span>
                      <span className="text-xs font-bold text-[#141414] uppercase">
                        {zones.find(z => z.id === activeAgent.zone_id)?.nom.split(" (")[0] || activeAgent.zone_id}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-4xs text-zinc-400 font-bold uppercase block">ITINÉRAIRE ACTUEL</span>
                      <span className="text-xs font-bold text-orange-500 font-mono">
                        {terrainInvoices.filter(f => f.statut_distribution === "A Livrer").length} RESTANTES / {terrainInvoices.length}
                      </span>
                    </div>
                  </div>

                  {/* FILTRES MOBILES POUR QUARTIERS ASSIGNÉS ET STATUTS */}
                  <div className="mt-3 grid grid-cols-2 gap-2 bg-zinc-50 p-2.5 border border-[#141414]">
                    <div>
                      <label className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">Quartier Assigné</label>
                      <select
                        className="w-full bg-white text-zinc-800 border border-zinc-400 px-2 py-1 rounded-none text-[10px] outline-none focus:ring-1 focus:ring-orange-500 font-bold font-mono"
                        value={selectedTerrainQuartier}
                        onChange={e => setSelectedTerrainQuartier(e.target.value)}
                      >
                        <option value="all">Tous les Quartiers ({terrainInvoices.length})</option>
                        {(() => {
                          const zoneObj = zones.find(z => z.id === activeAgent.zone_id);
                          const quartiers = zoneObj?.quartiers || [];
                          return quartiers.map(q => {
                            const count = terrainInvoices.filter(f => f.quartier === q).length;
                            return (
                              <option key={q} value={q}>
                                {q.toUpperCase()} ({count})
                              </option>
                            );
                          });
                        })()}
                      </select>
                    </div>

                    <div>
                      <label className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">Statut Livraison</label>
                      <select
                        className="w-full bg-white text-zinc-800 border border-zinc-400 px-2 py-1 rounded-none text-[10px] outline-none focus:ring-1 focus:ring-orange-500 font-bold font-mono"
                        value={selectedTerrainStatusFilter}
                        onChange={e => setSelectedTerrainStatusFilter(e.target.value)}
                      >
                        <option value="all">Tous les Statuts</option>
                        <option value="a_livrer">À Livrer ({terrainInvoices.filter(f => f.statut_distribution === "A Livrer").length})</option>
                        <option value="livre">Livré ({terrainInvoices.filter(f => f.statut_distribution === "Distribué").length})</option>
                        <option value="non_livre">Non Livré ({terrainInvoices.filter(f => f.statut_distribution !== "A Livrer" && f.statut_distribution !== "Distribué").length})</option>
                      </select>
                    </div>
                  </div>

                  {/* Route List */}
                  <div className="mt-4 flex flex-col gap-3">
                    {filteredTerrainInvoices.length === 0 ? (
                      <div className="py-12 text-center text-zinc-400 font-mono">
                        <CheckCircle className="w-12 h-12 text-emerald-500 mx-auto mb-2" />
                        <p className="text-xs font-bold text-zinc-800 uppercase">AUCUNE FACTURE TROUVÉE</p>
                        <p className="text-[10px] text-zinc-500 mt-1">Aucune facture ne correspond à vos filtres actuels de quartier et statut.</p>
                      </div>
                    ) : (
                      filteredTerrainInvoices.map(f => (
                        <div key={f.id} className="border border-[#141414] rounded-none p-3.5 bg-zinc-50 flex flex-col justify-between gap-3 shadow-[2px_2px_0px_#141414]">
                          <div className="flex justify-between items-start">
                            <div className="w-full">
                              <div className="flex items-center justify-between gap-2 border-b border-zinc-200 pb-2 mb-2">
                                <button
                                  onClick={() => setSelectedInvoiceHistory(f)}
                                  className="font-mono text-3xs font-extrabold text-zinc-400 hover:text-orange-500 transition-colors flex items-center gap-1 cursor-pointer"
                                  title="Consulter l'historique de suivi"
                                >
                                  <History className="w-3 h-3 text-orange-500" />
                                  <span>{f.id}</span>
                                </button>
                                <span className={`inline-block px-1.5 py-0.5 rounded-none text-[8px] font-extrabold border uppercase ${getStatusBadgeClass(f.statut_distribution)}`}>
                                  {f.statut_distribution === "Distribué" ? "LIVRÉ" : f.statut_distribution === "A Livrer" ? "À LIVRER" : f.statut_distribution}
                                </span>
                              </div>
                              
                              <h4 className="font-extrabold text-[#141414] text-xs font-sans uppercase">{f.nom_client}</h4>

                              {/* NUMÉRO D'APPEL */}
                              {f.numero_appel && (
                                <div className="mt-2 flex items-center justify-between bg-zinc-100 p-1.5 border border-zinc-200">
                                  <span className="text-[10px] text-zinc-800 font-mono font-bold flex items-center gap-1">
                                    <Phone className="w-3 h-3 text-orange-500 shrink-0" />
                                    {f.numero_appel}
                                  </span>
                                  <a
                                    href={`tel:${f.numero_appel}`}
                                    onClick={(e) => {
                                      e.preventDefault();
                                      showToast(`Appel simulé vers ${f.nom_client} (${f.numero_appel})`, "info");
                                    }}
                                    className="px-2 py-0.5 bg-[#141414] hover:bg-zinc-800 text-white text-[8px] font-extrabold uppercase font-mono tracking-wider"
                                  >
                                    Appeler
                                  </a>
                                </div>
                              )}

                              {/* ADRESSE EN COMPOSANTS (QUARTIER, RUE, PORTE) */}
                              <div className="mt-2.5 grid grid-cols-1 gap-1 text-[10px] text-zinc-700 bg-white p-2 border border-zinc-200">
                                <div className="flex items-center gap-1.5 border-b border-zinc-100 pb-1">
                                  <span className="text-4xs font-extrabold text-zinc-400 uppercase w-14">Quartier:</span>
                                  <span className="font-extrabold text-zinc-800 uppercase text-3xs">{f.quartier || "Non renseigné"}</span>
                                </div>
                                <div className="flex items-center gap-1.5 border-b border-zinc-100 pb-1">
                                  <span className="text-4xs font-extrabold text-zinc-400 uppercase w-14">Rue:</span>
                                  <span className="font-bold text-zinc-800 text-3xs">{f.rue || "Non renseignée"}</span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <span className="text-4xs font-extrabold text-zinc-400 uppercase w-14">Porte:</span>
                                  <span className="font-bold text-zinc-800 text-3xs">{f.porte || "Non renseignée"}</span>
                                </div>
                              </div>

                              {/* HISTORIQUE DE MISE À JOUR */}
                              {f.statut_distribution === "Distribué" && f.date_distribution && (
                                <div className="mt-2 p-2 bg-emerald-50 text-emerald-800 border border-emerald-300 font-bold text-[9px]">
                                  <span>📅 Heure de livraison : {new Date(f.date_distribution).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</span>
                                </div>
                              )}

                              {f.statut_distribution !== "Distribué" && f.statut_distribution !== "A Livrer" && (
                                <div className="mt-2 p-2 bg-rose-50 text-rose-800 border border-rose-300 font-bold text-[9px] flex flex-col gap-0.5">
                                  <span className="uppercase text-3xs text-rose-900">Motif de non-livraison :</span>
                                  <span className="italic">"{f.commentaire_terrain || "Aucun commentaire supplémentaire saisi"}"</span>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* LES TROIS BOUTONS : LIVRÉ, NON LIVRÉ, À LIVRER */}
                          <div className="pt-3 border-t border-zinc-200 border-dashed flex gap-1.5">
                            {/* Bouton À LIVRER */}
                            <button
                              onClick={() => handleInstantUpdateStatus(f.id, "A Livrer")}
                              disabled={f.statut_distribution === "A Livrer"}
                              className={`flex-1 py-1.5 px-2 font-bold text-[9px] text-center border transition-all uppercase tracking-wider font-mono ${
                                f.statut_distribution === "A Livrer"
                                  ? "bg-zinc-200 text-zinc-500 border-zinc-300 cursor-not-allowed"
                                  : "bg-white text-zinc-700 hover:bg-zinc-100 border-[#141414] shadow-sm"
                              }`}
                            >
                              À Livrer
                            </button>

                            {/* Bouton LIVRÉ */}
                            <button
                              onClick={() => handleInstantUpdateStatus(f.id, "Distribué")}
                              disabled={f.statut_distribution === "Distribué"}
                              className={`flex-1 py-1.5 px-2 font-bold text-[9px] text-center border transition-all uppercase tracking-wider font-mono ${
                                f.statut_distribution === "Distribué"
                                  ? "bg-emerald-100 text-emerald-800 border-emerald-300 cursor-not-allowed"
                                  : "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700 shadow-sm"
                              }`}
                            >
                              {f.statut_distribution === "Distribué" ? "✓ Livré" : "Livré"}
                            </button>

                            {/* Bouton NON LIVRÉ */}
                            <button
                              onClick={() => {
                                setSelectedInvoiceTerrain(f);
                                setTerrainStatus("Absent");
                                setTerrainComment("");
                              }}
                              className={`flex-1 py-1.5 px-2 font-bold text-[9px] text-center border transition-all uppercase tracking-wider font-mono ${
                                f.statut_distribution !== "A Livrer" && f.statut_distribution !== "Distribué"
                                  ? "bg-rose-100 text-rose-800 border-rose-300"
                                  : "bg-rose-600 hover:bg-rose-700 text-white border-rose-700 shadow-sm"
                              }`}
                            >
                              Non Livré
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
                </>
              )}

              {/* MODAL / BOTTOM SHEET : Saisie Résultat Terrain */}
              {selectedInvoiceTerrain && (
                <div className="fixed inset-0 z-50 bg-[#141414]/60 backdrop-blur-xs flex items-end justify-center p-4">
                  <div className="bg-white rounded-none max-w-sm w-full p-5 shadow-[8px_8px_0px_#141414] border-2 border-[#141414]">
                    <div className="flex justify-between items-center pb-3 border-b border-[#141414] border-dashed">
                      <h4 className="font-bold text-xs uppercase text-rose-600">
                        Motif de Non-Livraison ({selectedInvoiceTerrain.id})
                      </h4>
                      <button onClick={() => setSelectedInvoiceTerrain(null)} className="p-1 text-zinc-500 hover:bg-zinc-100 rounded-none border border-[#141414]">
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <form onSubmit={handleUpdateDistribution} className="mt-4 flex flex-col gap-4">
                      <div>
                        <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">MOTIF PRÉDÉFINI OBLIGATOIRE *</label>
                        <select
                          className="w-full px-3 py-2 border border-[#141414] bg-white rounded-none text-xs font-bold text-zinc-800 outline-none focus:ring-1 focus:ring-orange-500"
                          value={terrainStatus === "Distribué" ? "Absent" : terrainStatus}
                          onChange={e => setTerrainStatus(e.target.value as Facture["statut_distribution"])}
                          required
                        >
                          <option value="Absent">Absent (Client injoignable / Maison fermée)</option>
                          <option value="Adresse Incomplète">Adresse Incomplète (Manque porte, rue...)</option>
                          <option value="Adresse Introuvable">Adresse Introuvable (Indications fausses)</option>
                          <option value="Déménagement">Déménagement (N'habite plus ici)</option>
                          <option value="Client Inconnu">Client Inconnu (Nom erroné)</option>
                          <option value="Refus">Refus (Rejette la facture)</option>
                        </select>
                      </div>

                      <div>
                        <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">DÉTAILS OU COMMENTAIRES TERRAIN *</label>
                        <textarea
                          className="w-full p-2.5 border border-[#141414] bg-white rounded-none text-xs font-bold outline-none focus:ring-1 focus:ring-orange-500"
                          rows={3}
                          placeholder="Saisissez des précisions obligatoires (ex: maison close, injoignable...)"
                          value={terrainComment}
                          onChange={e => setTerrainComment(e.target.value)}
                          required
                        />
                      </div>

                      <button
                        type="submit"
                        className="w-full bg-rose-600 hover:bg-rose-700 text-white font-bold py-2.5 rounded-none text-xs border border-[#141414] shadow-[4px_4px_0px_#141414] transition-all font-mono uppercase"
                      >
                        ENREGISTRER LE RETOUR TERRAIN
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: VUE BACK-OFFICE (GUEST ADDRESS RECTIFICATION) */}
          {!loading && stats && activeTab === "backoffice" && (
            <div className="flex flex-col gap-6 animate-fade-in font-mono">
              <div className="bg-[#141414] text-white rounded-none p-5 border border-[#141414] shadow-[4px_4px_0px_#f97316]">
                <span className="text-[9px] font-mono font-bold text-orange-500 uppercase tracking-widest bg-zinc-950 px-2 py-1 rounded-none border border-zinc-800">
                  ESPACE BACK-OFFICE (BUREAU)
                </span>
                <h2 className="text-sm font-bold mt-3 flex items-center gap-2 uppercase">
                  <Phone className="w-5 h-5 text-orange-500 shrink-0" />
                  GESTION DES ANOMALIES DE LIVRAISON
                </h2>
                <p className="text-[10px] text-zinc-400 mt-1 leading-relaxed">Les 4 agents de bureau filtrent ici toutes les factures en échec. Ils appellent le client au téléphone, saisissent la nouvelle adresse et réaffectent à une zone pour redistribution.</p>

                </div>

              {/* List/Table of Returned Invoices */}
              <div className="bg-white rounded-none shadow-[4px_4px_0px_#141414] border border-[#141414] overflow-hidden">
                <div className="p-4 border-b border-[#141414] bg-zinc-50 flex justify-between items-center">
                  <span className="text-xs font-bold text-[#141414] uppercase tracking-wider">Factures à traiter par appel : <strong className="text-orange-500">{backofficeInvoices.length}</strong> anomalies en attente</span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-zinc-50 border-b border-[#141414] text-zinc-700 font-mono font-bold text-[10px] uppercase tracking-wider">
                        <th className="px-4 py-3">FACTURE / CLIENT</th>
                        <th className="px-4 py-3">NUMÉRO D'APPEL CLIENT</th>
                        <th className="px-4 py-3">ANOMALIE TERRAIN</th>
                        <th className="px-4 py-3">STATUT BO</th>
                        <th className="px-4 py-3 text-right">ACTION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200">
                      {backofficeInvoices.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-12 text-center text-zinc-400 font-bold">
                            <CheckCircle className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
                            AUCUNE ANOMALIE À TRAITER. TOUTES LES FACTURES SONT DISTRIBUÉES !
                          </td>
                        </tr>
                      ) : (
                        backofficeInvoices.map(f => (
                          <tr key={f.id} className="hover:bg-zinc-50/50 transition-colors bg-white">
                            <td className="px-4 py-3.5">
                              <span className="font-mono text-3xs font-bold text-zinc-400 block">{f.id}</span>
                              <span className="font-bold text-[#141414] font-sans">{f.nom_client}</span>
                            </td>
                            <td className="px-4 py-3.5 font-mono text-zinc-600 font-bold">
                              {f.numero_appel}
                            </td>
                            <td className="px-4 py-3.5 max-w-xxs">
                              <span className="inline-block px-2 py-0.5 rounded-none text-[8px] font-bold bg-rose-50 border border-rose-500 text-rose-800 mb-1">
                                {f.statut_distribution.toUpperCase()}
                              </span>
                              <p className="text-[10px] text-zinc-500 italic truncate font-sans" title={f.commentaire_terrain}>
                                "{f.commentaire_terrain || "Aucun commentaire"}"
                              </p>
                            </td>
                            <td className="px-4 py-3.5">
                              <span className={`inline-block px-2 py-0.5 rounded-none text-[9px] font-bold border ${getBOStatusBadgeClass(f.statut_correction_bo)}`}>
                                {f.statut_correction_bo.toUpperCase()}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  onClick={() => setSelectedInvoiceHistory(f)}
                                  className="px-2 py-1.5 bg-white hover:bg-[#141414] hover:text-white text-zinc-800 transition-all rounded-none border border-[#141414] text-3xs font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer"
                                  title="Voir l'historique complet"
                                >
                                  <History className="w-3.5 h-3.5 text-orange-500" />
                                </button>
                                <button
                                  onClick={() => {
                                    setSelectedInvoiceBO(f);
                                    setBoNewAddress(f.nouvelle_adresse_bo || "");
                                    setBoCorrectionStatus(f.statut_correction_bo === "Corrigé" ? "En Cours" : f.statut_correction_bo);
                                    setBoReassignZone(f.zone_id);
                                  }}
                                  className="px-3 py-1.5 bg-[#141414] hover:bg-orange-500 hover:text-white transition-all text-white rounded-none border border-[#141414] text-3xs font-mono font-bold uppercase tracking-wider"
                                >
                                  Traiter par Appel
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* BACK-OFFICE EDITING DRAWER */}
              {selectedInvoiceBO && (
                <div className="fixed inset-0 z-50 bg-[#141414]/60 backdrop-blur-xs flex items-center justify-center p-4">
                  <div className="bg-white rounded-none max-w-md w-full p-6 shadow-[8px_8px_0px_#141414] border-2 border-[#141414]">
                    <div className="flex justify-between items-center pb-3 border-b border-[#141414] border-dashed">
                      <div>
                        <h4 className="font-bold text-xs uppercase text-[#141414]">
                          Appel & Correction : {selectedInvoiceBO.id}
                        </h4>
                        <p className="text-[10px] text-zinc-400 font-bold uppercase mt-1">CLIENT : {selectedInvoiceBO.nom_client}</p>
                      </div>
                      <button onClick={() => setSelectedInvoiceBO(null)} className="p-1 text-zinc-500 hover:bg-zinc-100 rounded-none border border-[#141414]">
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <form onSubmit={handleCorrectBO} className="mt-4 flex flex-col gap-4">
                      {/* Client Call Card */}
                      <div className="bg-zinc-50 p-3 rounded-none border border-[#141414] border-dashed text-xs">
                        <span className="text-[9px] font-bold text-orange-500 block uppercase tracking-wider font-mono">FICHE D'APPEL TÉLÉPHONIQUE</span>
                        <div className="flex justify-between items-center mt-2">
                          <div>
                            <p className="font-bold text-zinc-700 font-sans">Destinataire : {selectedInvoiceBO.nom_client}</p>
                            <p className="font-mono text-zinc-600 font-bold text-xs mt-0.5">{selectedInvoiceBO.numero_appel}</p>
                          </div>
                          <a
                            href={`tel:${selectedInvoiceBO.numero_appel}`}
                            className="bg-orange-500 text-white font-bold px-3 py-1.5 rounded-none border border-[#141414] hover:bg-[#141414] transition-all flex items-center gap-1.5 text-3xs uppercase font-mono shadow-[2px_2px_0px_#141414]"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            Lancer Appel
                          </a>
                        </div>
                        <div className="mt-2.5 pt-2.5 border-t border-zinc-300 border-dashed text-[10px] text-zinc-500 font-sans">
                          <strong>Anomalie terrain signalée :</strong> "{selectedInvoiceBO.commentaire_terrain || "Aucun détail fourni."}"
                        </div>
                      </div>

                      <div>
                        <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">NOUVELLE ADRESSE PRÉCISÉE (BO) *</label>
                        <input
                          type="text"
                          className="w-full px-3 py-2 border border-[#141414] bg-white rounded-none text-xs font-bold outline-none focus:ring-1 focus:ring-orange-500"
                          placeholder="Exemple: Zone 1, Korofina Nord, Porte 12, à côté de la Mosquée"
                          value={boNewAddress}
                          onChange={e => setBoNewAddress(e.target.value)}
                          required={boCorrectionStatus === "Corrigé"}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">STATUT CORRECTION *</label>
                          <select
                            className="w-full px-3 py-2 border border-[#141414] bg-white rounded-none text-xs font-bold outline-none focus:ring-1 focus:ring-orange-500"
                            value={boCorrectionStatus}
                            onChange={e => setBoCorrectionStatus(e.target.value as Facture["statut_correction_bo"])}
                          >
                            <option value="A Traiter">A Traiter (À appeler)</option>
                            <option value="En Cours">En Cours (Appel sans réponse)</option>
                            <option value="Corrigé">Corrigé (Adresse validée)</option>
                            <option value="Retour Définitif">Retour Définitif (Injoignable / Rejet total)</option>
                          </select>
                        </div>

                        <div>
                          <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">RÉASSIGNER ZONE</label>
                          <select
                            className="w-full px-3 py-2 border border-[#141414] bg-white rounded-none text-xs font-bold outline-none focus:ring-1 focus:ring-orange-500 disabled:opacity-50"
                            value={boReassignZone}
                            onChange={e => setBoReassignZone(e.target.value)}
                            disabled={boCorrectionStatus !== "Corrigé"}
                          >
                            {zones.map(z => (
                              <option key={z.id} value={z.id}>{z.nom.split(" (")[0].toUpperCase()}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="text-[9px] text-zinc-700 italic bg-amber-50 p-2.5 border border-amber-300 rounded-none leading-relaxed font-bold">
                        Si vous passez le statut à <strong>"Corrigé"</strong>, la facture reviendra automatiquement en statut <strong>"A Livrer"</strong> et sera assignée à l'agent de la nouvelle zone pour livraison demain.
                      </div>

                      <button
                        type="submit"
                        className="w-full bg-[#141414] hover:bg-zinc-800 text-white font-bold py-2.5 rounded-none text-xs border border-[#141414] shadow-[4px_4px_0px_#f97316] transition-all font-mono uppercase"
                      >
                        Enregistrer la Correction BO
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: NEW INVOICE CREATION FOR TESTS */}
          {!loading && stats && activeTab === "new-invoice" && (
            <div className="flex flex-col gap-6 max-w-xl mx-auto w-full animate-fade-in font-mono">
              <div className="bg-white rounded-none shadow-[4px_4px_0px_#141414] border border-[#141414] p-6 w-full">
                <h2 className="text-sm font-extrabold text-zinc-950 flex items-center gap-2 mb-2 uppercase">
                  <Database className="w-5 h-5 text-orange-500" />
                  IMPORT DE FACTURES (EXCEL)
                </h2>
                <p className="text-[10px] text-zinc-500 mb-6 font-medium">Téléchargez le modèle Excel, remplissez-le et importez vos factures en masse.</p>

                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    onClick={handleDownloadTemplate}
                    className="flex-1 bg-white border border-[#141414] text-[#141414] py-2 px-4 text-xs font-bold uppercase tracking-widest hover:bg-zinc-50 transition-colors flex items-center justify-center gap-2 shadow-[2px_2px_0px_#141414] active:shadow-none active:translate-y-[2px] active:translate-x-[2px]"
                  >
                    <Download className="w-4 h-4" />
                    Modèle Excel
                  </button>

                  <div className="flex-1 relative">
                    <input
                      type="file"
                      accept=".xlsx, .xls, .csv"
                      onChange={handleFileUpload}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      id="excel-upload"
                    />
                    <label
                      htmlFor="excel-upload"
                      className="w-full bg-[#141414] text-white py-2 px-4 text-xs font-bold uppercase tracking-widest hover:bg-orange-500 transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-[2px_2px_0px_#141414] active:shadow-none active:translate-y-[2px] active:translate-x-[2px]"
                    >
                      <Plus className="w-4 h-4" />
                      Importer fichier
                    </label>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-none shadow-[4px_4px_0px_#141414] border border-[#141414] p-6 w-full">
                <h2 className="text-sm font-extrabold text-zinc-950 flex items-center gap-2 mb-2 uppercase">
                  <FileText className="w-5 h-5 text-orange-500" />
                  SAISIE MANUELLE DE FACTURE
                </h2>
                <p className="text-[10px] text-zinc-500 mb-6 font-medium">Ajoutez une facture fictive pour simuler le flux logistique et tester la distribution d'une nouvelle adresse.</p>

                <form onSubmit={handleCreateInvoice} className="flex flex-col gap-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">Nom du client *</label>
                    <input
                      type="text"
                      placeholder="ex: Seydou Keita"
                      className="w-full px-3 py-2 border border-[#141414] bg-white rounded-none text-xs font-bold outline-none focus:ring-1 focus:ring-orange-500"
                      value={newInvoiceForm.nom_client}
                      onChange={e => setNewInvoiceForm({ ...newInvoiceForm, nom_client: e.target.value })}
                      required
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">NUMÉRO D'APPEL CLIENT *</label>
                    <input
                      type="text"
                      placeholder="ex: +223 76 54 32 10 ou 76543210"
                      className="w-full px-3 py-2 border border-[#141414] bg-white rounded-none text-xs font-bold outline-none focus:ring-1 focus:ring-orange-500"
                      value={newInvoiceForm.numero_appel}
                      onChange={e => setNewInvoiceForm({ ...newInvoiceForm, numero_appel: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">Quartier *</label>
                    {(() => {
                      const selectedZoneObj = zones.find(z => z.id === newInvoiceForm.zone_id);
                      const zoneQuartiers = selectedZoneObj?.quartiers || [];
                      if (zoneQuartiers.length > 0) {
                        return (
                          <select
                            className="w-full px-3 py-2 border border-[#141414] bg-white rounded-none text-xs font-bold outline-none focus:ring-1 focus:ring-orange-500 text-zinc-800"
                            value={newInvoiceForm.quartier}
                            onChange={e => setNewInvoiceForm({ ...newInvoiceForm, quartier: e.target.value })}
                            required
                          >
                            <option value="">Sélectionner...</option>
                            {zoneQuartiers.map(q => (
                              <option key={q} value={q}>{q.toUpperCase()}</option>
                            ))}
                          </select>
                        );
                      } else {
                        return (
                          <input
                            type="text"
                            placeholder="ex: Djélibougou"
                            className="w-full px-3 py-2 border border-[#141414] bg-white rounded-none text-xs font-bold outline-none focus:ring-1 focus:ring-orange-500"
                            value={newInvoiceForm.quartier}
                            onChange={e => setNewInvoiceForm({ ...newInvoiceForm, quartier: e.target.value })}
                            required
                          />
                        );
                      }
                    })()}
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">RUE/PORTE *</label>
                    <input
                      type="text"
                      placeholder="ex: Rue 144, Porte 12"
                      className="w-full px-3 py-2 border border-[#141414] bg-white rounded-none text-xs font-bold outline-none focus:ring-1 focus:ring-orange-500"
                      value={newInvoiceForm.rue_porte}
                      onChange={e => setNewInvoiceForm({ ...newInvoiceForm, rue_porte: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">Zone de Bamako *</label>
                    <select
                      className="w-full px-3 py-2 border border-[#141414] bg-white rounded-none text-xs font-bold outline-none focus:ring-1 focus:ring-orange-500"
                      value={newInvoiceForm.zone_id}
                      onChange={e => {
                        const zoneId = e.target.value;
                        // Trouver un agent de cette zone
                        const zoneAgents = users.filter(u => u.role === "Terrain" && u.zone_id === zoneId);
                        const agentId = zoneAgents.length > 0 ? zoneAgents[0].id : "";
                        const zoneObj = zones.find(z => z.id === zoneId);
                        const firstQuartier = zoneObj?.quartiers && zoneObj.quartiers.length > 0 ? zoneObj.quartiers[0] : "";
                        setNewInvoiceForm({
                          ...newInvoiceForm,
                          zone_id: zoneId,
                          agent_terrain_id: agentId,
                          quartier: firstQuartier
                        });
                      }}
                      required
                    >
                      <option value="">Sélectionner une Zone</option>
                      {zones.map(z => (
                        <option key={z.id} value={z.id}>{z.nom.split(" (")[0].toUpperCase()}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">Agent Terrain Assigné</label>
                    <select
                      className="w-full px-3 py-2 border border-[#141414] bg-white rounded-none text-xs font-bold outline-none focus:ring-1 focus:ring-orange-500"
                      value={newInvoiceForm.agent_terrain_id}
                      onChange={e => setNewInvoiceForm({ ...newInvoiceForm, agent_terrain_id: e.target.value })}
                    >
                      <option value="">Non assigné (Attribution automatique)</option>
                      {users
                        .filter(u => u.role === "Terrain" && (!newInvoiceForm.zone_id || u.zone_id === newInvoiceForm.zone_id))
                        .map(u => (
                          <option key={u.id} value={u.id}>{u.nom.toUpperCase()}</option>
                        ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">Période de la Facture</label>
                  <input
                    type="text"
                    placeholder="ex: Juin 2026, 06/2026..."
                    className="w-full px-3 py-2 border border-[#141414] bg-white rounded-none text-xs font-bold outline-none focus:ring-1 focus:ring-orange-500"
                    value={newInvoiceForm.periode_facture}
                    onChange={e => setNewInvoiceForm({ ...newInvoiceForm, periode_facture: e.target.value })}
                  />
                  <p className="text-[9px] text-zinc-400 mt-1">Laissez vide si inconnu (ex: Juin 2026)</p>
                </div>

                <div className="mt-4 flex gap-3">
                  <button
                    type="submit"
                    className="flex-1 bg-[#141414] hover:bg-zinc-800 text-white font-bold py-2.5 rounded-none text-xs border border-[#141414] shadow-[4px_4px_0px_#f97316] transition-all font-mono uppercase"
                  >
                    Créer la Facture
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("dashboard")}
                    className="px-4 py-2.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-bold rounded-none border border-[#141414] text-xs transition-colors uppercase font-mono"
                  >
                    Annuler
                  </button>
                </div>
              </form>
            </div>
          </div>
          )}

          {/* TAB 6: ADMIN SETTINGS & RESET */}
          {!loading && stats && activeTab === "admin" && (
            <div className="bg-white rounded-none shadow-[4px_4px_0px_#141414] border border-[#141414] p-6 max-w-4xl mx-auto w-full animate-fade-in font-mono">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 pb-4 border-b border-[#141414] border-dashed">
                <div>
                  <h2 className="text-sm font-extrabold text-zinc-950 flex items-center gap-2 mb-1 uppercase">
                    <Database className="w-5 h-5 text-orange-500" />
                    ESPACE ADMINISTRATION DU MVP
                  </h2>
                  <p className="text-[10px] text-zinc-500 font-medium">Configurez les agents de terrain, gérez les zones logistiques et distribuez les quartiers de Bamako.</p>
                </div>
              </div>

              {/* Navigation des sous-onglets Admin */}
              <div className="flex border-b border-[#141414] mb-6 gap-2">
                <button
                  onClick={() => setAdminSubTab("agents")}
                  className={`px-4 py-2 text-xs font-bold transition-all border-t border-x border-transparent uppercase ${
                    adminSubTab === "agents"
                      ? "bg-zinc-100 text-[#141414] border-[#141414] -mb-px"
                      : "text-zinc-500 hover:text-[#141414]"
                  }`}
                >
                  Agents Terrain ({users.filter(u => u.role === "Terrain").length})
                </button>
                <button
                  onClick={() => setAdminSubTab("zones")}
                  className={`px-4 py-2 text-xs font-bold transition-all border-t border-x border-transparent uppercase ${
                    adminSubTab === "zones"
                      ? "bg-zinc-100 text-[#141414] border-[#141414] -mb-px"
                      : "text-zinc-500 hover:text-[#141414]"
                  }`}
                >
                  Zones & Quartiers ({zones.length})
                </button>
                <button
                  onClick={() => setAdminSubTab("system")}
                  className={`px-4 py-2 text-xs font-bold transition-all border-t border-x border-transparent uppercase ${
                    adminSubTab === "system"
                      ? "bg-zinc-100 text-[#141414] border-[#141414] -mb-px"
                      : "text-zinc-500 hover:text-[#141414]"
                  }`}
                >
                  Système
                </button>
              </div>

              {/* SOUS-ONGLET 1 : AGENTS TERRAIN */}
              {adminSubTab === "agents" && (
                <div className="flex flex-col gap-6">
                  {/* Formulaire de création d'agent */}
                  <div className="border border-[#141414] p-5 bg-zinc-50">
                    <h3 className="text-xs font-extrabold uppercase text-[#141414] flex items-center gap-2 mb-3">
                      <UserPlus className="w-4 h-4 text-orange-500" />
                      CRÉER UN NOUVEL AGENT DE TERRAIN
                    </h3>
                    <form onSubmit={handleCreateAgent} className="flex flex-col gap-4">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                          <label className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">Nom Complet *</label>
                          <input
                            type="text"
                            required
                            placeholder="ex: Harouna Coulibaly"
                            className="w-full px-3 py-1.5 border border-[#141414] bg-white rounded-none text-xs font-bold outline-none focus:ring-1 focus:ring-orange-500"
                            value={newAgentName}
                            onChange={e => setNewAgentName(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">N° de téléphone *</label>
                          <input
                            type="tel"
                            required
                            placeholder="ex: +223 70000000"
                            className="w-full px-3 py-1.5 border border-[#141414] bg-white rounded-none text-xs font-bold outline-none focus:ring-1 focus:ring-orange-500"
                            value={newAgentPhone}
                            onChange={e => setNewAgentPhone(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">Zone Assignée (Optionnel)</label>
                          <select
                            className="w-full px-3 py-1.5 border border-[#141414] bg-white rounded-none text-xs font-bold outline-none focus:ring-1 focus:ring-orange-500"
                            value={newAgentZoneId}
                            onChange={e => {
                              setNewAgentZoneId(e.target.value);
                              setNewAgentQuartiers([]); // Reset quartiers on zone change
                            }}
                          >
                            <option value="">Aucune (Non assigné)</option>
                            {zones.map(z => (
                              <option key={z.id} value={z.id}>
                                {z.nom.split(" (")[0].toUpperCase()}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      
                      {newAgentZoneId && zones.find(z => z.id === newAgentZoneId)?.quartiers && zones.find(z => z.id === newAgentZoneId)!.quartiers!.length > 0 && (
                        <div>
                          <label className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">Quartiers Couverts (Optionnel)</label>
                          <div className="flex flex-wrap gap-2">
                            {zones.find(z => z.id === newAgentZoneId)?.quartiers?.map(q => (
                              <label key={q} className="flex items-center gap-1.5 bg-white border border-zinc-200 px-2 py-1 cursor-pointer hover:bg-zinc-50">
                                <input
                                  type="checkbox"
                                  className="accent-orange-500"
                                  checked={newAgentQuartiers.includes(q)}
                                  onChange={e => {
                                    if (e.target.checked) {
                                      setNewAgentQuartiers([...newAgentQuartiers, q]);
                                    } else {
                                      setNewAgentQuartiers(newAgentQuartiers.filter(x => x !== q));
                                    }
                                  }}
                                />
                                <span className="text-[10px] font-bold text-zinc-700 uppercase">{q}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="self-end">
                        <button
                          type="submit"
                          className="bg-[#141414] hover:bg-zinc-800 text-white font-bold py-1.5 px-6 rounded-none text-xs border border-[#141414] shadow-[3px_3px_0px_#f97316] transition-all uppercase"
                        >
                          Ajouter l'Agent
                        </button>
                      </div>
                    </form>
                  </div>

                  {/* Liste des agents terrain existants */}
                  <div className="border border-[#141414] overflow-hidden">
                    <div className="bg-[#141414] text-white px-4 py-2.5 text-[10px] font-bold uppercase tracking-widest flex justify-between">
                      <span>NOM & CONTACT</span>
                      <span className="mr-32">ZONE DE COUVERTURE ASSIGNÉE</span>
                    </div>
                    <div className="divide-y divide-[#141414] bg-white">
                      {users.filter(u => u.role === "Terrain").length === 0 ? (
                        <div className="text-center py-8 text-xs text-zinc-400 font-bold">AUCUN AGENT DE TERRAIN ENREGISTRÉ</div>
                      ) : (
                        users.filter(u => u.role === "Terrain").map(u => {
                          if (editingAgentId === u.id) {
                            return (
                              <div key={u.id} className="p-4 flex flex-col gap-3 bg-zinc-50 border-b border-[#141414]">
                                <div className="flex flex-col sm:flex-row gap-2">
                                  <input
                                    type="text"
                                    className="px-2 py-1.5 border border-[#141414] text-xs outline-none flex-1 font-bold"
                                    value={editAgentName}
                                    onChange={e => setEditAgentName(e.target.value)}
                                  />
                                  <input
                                    type="tel"
                                    className="px-2 py-1.5 border border-[#141414] text-xs outline-none flex-1 font-bold"
                                    value={editAgentPhone}
                                    onChange={e => setEditAgentPhone(e.target.value)}
                                  />
                                  <select
                                    className="px-2 py-1.5 border border-[#141414] bg-white text-xs font-bold outline-none flex-1"
                                    value={editAgentZoneId}
                                    onChange={e => {
                                      setEditAgentZoneId(e.target.value);
                                      setEditAgentQuartiers([]); // Reset quartiers on zone change
                                    }}
                                  >
                                    <option value="">NON ASSIGNÉ</option>
                                    {zones.map(z => (
                                      <option key={z.id} value={z.id}>
                                        {z.nom.split(" (")[0].toUpperCase()}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                {editAgentZoneId && zones.find(z => z.id === editAgentZoneId)?.quartiers && zones.find(z => z.id === editAgentZoneId)!.quartiers!.length > 0 && (
                                  <div>
                                    <label className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">Quartiers Couverts</label>
                                    <div className="flex flex-wrap gap-2">
                                      {zones.find(z => z.id === editAgentZoneId)?.quartiers?.map(q => (
                                        <label key={q} className="flex items-center gap-1.5 bg-white border border-zinc-200 px-2 py-1 cursor-pointer hover:bg-zinc-50">
                                          <input
                                            type="checkbox"
                                            className="accent-orange-500"
                                            checked={editAgentQuartiers.includes(q)}
                                            onChange={e => {
                                              if (e.target.checked) {
                                                setEditAgentQuartiers([...editAgentQuartiers, q]);
                                              } else {
                                                setEditAgentQuartiers(editAgentQuartiers.filter(x => x !== q));
                                              }
                                            }}
                                          />
                                          <span className="text-[10px] font-bold text-zinc-700 uppercase">{q}</span>
                                        </label>
                                      ))}
                                    </div>
                                  </div>
                                )}
                                <div className="flex items-center gap-2 self-end mt-1">
                                  <button onClick={handleEditAgentSave} className="px-4 py-1.5 bg-emerald-100 text-emerald-800 border border-[#141414] shadow-[2px_2px_0px_#141414] text-xs font-bold uppercase hover:bg-emerald-200">Enregistrer</button>
                                  <button onClick={() => setEditingAgentId(null)} className="px-4 py-1.5 bg-zinc-100 text-zinc-700 border border-[#141414] shadow-[2px_2px_0px_#141414] text-xs font-bold uppercase hover:bg-zinc-200">Annuler</button>
                                </div>
                              </div>
                            );
                          }
                          return (
                            <div key={u.id} className="p-4 flex flex-col sm:flex-row justify-between sm:items-center gap-4 hover:bg-zinc-50/50 transition-colors">
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-bold text-zinc-900 uppercase flex items-center gap-1.5">
                                  <span>{u.nom}</span>
                                  <span className="text-[9px] text-zinc-400 font-mono font-medium">({u.id})</span>
                                </div>
                                <div className="text-[10px] text-zinc-500 mt-0.5">{u.telephone}</div>
                                {u.quartiers && u.quartiers.length > 0 && (
                                  <div className="flex flex-wrap gap-1 mt-1.5">
                                    {u.quartiers.map(q => (
                                      <span key={q} className="px-1.5 py-0.5 bg-zinc-100 border border-[#141414] text-[8px] font-bold text-zinc-600 uppercase">
                                        {q}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                              <div className="flex items-center gap-4 shrink-0">
                                <div className="flex flex-col">
                                  <select
                                    className="px-2.5 py-1 border border-[#141414] bg-white text-3xs font-bold outline-none focus:ring-1 focus:ring-orange-500"
                                    value={u.zone_id || ""}
                                    onChange={e => handleUpdateAgentZone(u.id, e.target.value)}
                                  >
                                    <option value="">NON ASSIGNÉ</option>
                                    {zones.map(z => (
                                      <option key={z.id} value={z.id}>
                                        {z.nom.split(" (")[0].toUpperCase()}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div className="flex items-center gap-2">
                                  <button
                                    onClick={() => {
                                      const agentStat = computedStatsAgents.find(a => a.id === u.id);
                                      if (agentStat) {
                                        setSelectedAgentDetail(agentStat);
                                        setActiveTab("dashboard");
                                      } else {
                                        showToast("Statistiques non disponibles pour cet agent actuellement", "info");
                                      }
                                    }}
                                    className="p-1.5 text-blue-600 hover:bg-blue-50 border border-[#141414] rounded-none hover:text-blue-700 transition-colors shadow-[1px_1px_0px_#141414]"
                                    title="Voir les détails de l'agent"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => {
                                      setEditingAgentId(u.id);
                                      setEditAgentName(u.nom);
                                      setEditAgentPhone(u.telephone);
                                      setEditAgentZoneId(u.zone_id || "");
                                      setEditAgentQuartiers(u.quartiers || []);
                                    }}
                                    className="p-1.5 text-zinc-600 hover:bg-zinc-100 border border-[#141414] rounded-none hover:text-zinc-800 transition-colors shadow-[1px_1px_0px_#141414]"
                                    title="Modifier l'agent"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteAgent(u.id, u.nom)}
                                    className="p-1.5 text-rose-600 hover:bg-rose-50 border border-[#141414] rounded-none hover:text-rose-700 transition-colors shadow-[1px_1px_0px_#141414]"
                                    title="Supprimer l'agent de terrain"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* SOUS-ONGLET 2 : ZONES & QUARTIERS */}
              {adminSubTab === "zones" && (
                <div className="flex flex-col gap-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Formulaire de création de zone */}
                    <div className="border border-[#141414] p-5 bg-zinc-50">
                      <h3 className="text-xs font-extrabold uppercase text-[#141414] flex items-center gap-2 mb-3">
                        <MapPin className="w-4 h-4 text-orange-500" />
                        CRÉER UNE NOUVELLE ZONE LOGISTIQUE
                      </h3>
                      <form onSubmit={handleCreateZone} className="flex flex-col gap-3">
                        <div>
                          <label className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">Nom de la Zone *</label>
                          <input
                            type="text"
                            required
                            placeholder="ex: Zone 8 (Kalaban Coro, etc.)"
                            className="w-full px-3 py-1.5 border border-[#141414] bg-white rounded-none text-xs font-bold outline-none focus:ring-1 focus:ring-orange-500"
                            value={newZoneName}
                            onChange={e => setNewZoneName(e.target.value)}
                          />
                        </div>
                        <div>
                          <label className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">Quartiers Initiaux (Séparés par des virgules)</label>
                          <input
                            type="text"
                            placeholder="ex: Doumanzana, Fadjiguila"
                            className="w-full px-3 py-1.5 border border-[#141414] bg-white rounded-none text-xs font-bold outline-none focus:ring-1 focus:ring-orange-500"
                            value={newZoneQuartiersInput}
                            onChange={e => setNewZoneQuartiersInput(e.target.value)}
                          />
                        </div>
                        <button
                          type="submit"
                          className="w-full mt-2 bg-[#141414] hover:bg-zinc-800 text-white font-bold py-1.5 px-4 rounded-none text-xs border border-[#141414] shadow-[3px_3px_0px_#f97316] transition-all uppercase"
                        >
                          Créer la Zone
                        </button>
                      </form>
                    </div>

                    {/* Formulaire d'ajout rapide de quartier */}
                    <div className="border border-[#141414] p-5 bg-zinc-50">
                      <h3 className="text-xs font-extrabold uppercase text-[#141414] flex items-center gap-2 mb-3">
                        <Plus className="w-4 h-4 text-orange-500" />
                        AJOUTER DES QUARTIERS À UNE ZONE
                      </h3>
                      <form onSubmit={handleAddQuarterToZone} className="flex flex-col gap-3">
                        <div>
                          <label className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">Zone Cible *</label>
                          <select
                            required
                            className="w-full px-3 py-1.5 border border-[#141414] bg-white rounded-none text-xs font-bold outline-none focus:ring-1 focus:ring-orange-500"
                            value={selectedZoneForQuarter}
                            onChange={e => setSelectedZoneForQuarter(e.target.value)}
                          >
                            <option value="">Sélectionner une Zone</option>
                            {zones.map(z => (
                              <option key={z.id} value={z.id}>
                                {z.nom.split(" (")[0].toUpperCase()}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest block mb-1">Nom du Quartier à ajouter *</label>
                          <input
                            type="text"
                            required
                            placeholder="ex: Sotuba ACI"
                            className="w-full px-3 py-1.5 border border-[#141414] bg-white rounded-none text-xs font-bold outline-none focus:ring-1 focus:ring-orange-500"
                            value={newQuarterName}
                            onChange={e => setNewQuarterName(e.target.value)}
                          />
                        </div>
                        <button
                          type="submit"
                          className="w-full mt-2 bg-[#141414] hover:bg-zinc-800 text-white font-bold py-1.5 px-4 rounded-none text-xs border border-[#141414] shadow-[3px_3px_0px_#f97316] transition-all uppercase"
                        >
                          Ajouter le Quartier
                        </button>
                      </form>
                    </div>
                  </div>

                  {/* Liste détaillée des Zones & Quartiers */}
                  <div className="border border-[#141414] overflow-hidden">
                    <div className="bg-[#141414] text-white px-4 py-2.5 text-[10px] font-bold uppercase tracking-widest">
                      ZONES ET QUARTIERS ENREGISTRÉS
                    </div>
                    <div className="divide-y divide-[#141414] bg-white">
                      {zones.length === 0 ? (
                        <div className="text-center py-8 text-xs text-zinc-400 font-bold">AUCUNE ZONE LOGISTIQUE ENREGISTRÉE</div>
                      ) : (
                        zones.map(z => {
                          const cleanZoneName = z.nom.split(" (")[0];
                          const listQuartiers = z.quartiers || [];
                          return (
                            <div key={z.id} className="p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 hover:bg-zinc-50/50 transition-colors">
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-extrabold text-zinc-900 uppercase flex items-center gap-1.5">
                                  <span>{cleanZoneName}</span>
                                  <span className="text-[9px] text-zinc-400 font-mono font-medium">({z.id})</span>
                                </div>
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                  {listQuartiers.length === 0 ? (
                                    <span className="text-3xs text-zinc-400 font-bold uppercase italic">Aucun quartier dans cette zone</span>
                                  ) : (
                                    listQuartiers.map(quarter => (
                                      <span
                                        key={quarter}
                                        className="inline-flex items-center gap-1 bg-zinc-100 border border-zinc-300 text-[9px] font-bold px-2 py-0.5 rounded-none text-zinc-700 uppercase"
                                      >
                                        <span>{quarter}</span>
                                        <button
                                          onClick={() => handleRemoveQuarterFromZone(z.id, quarter)}
                                          className="text-zinc-400 hover:text-rose-600 font-extrabold text-[10px] leading-none transition-colors ml-1"
                                          title={`Retirer ${quarter} de la zone`}
                                        >
                                          ×
                                        </button>
                                      </span>
                                    ))
                                  )}
                                </div>
                              </div>
                              <div className="shrink-0">
                                <button
                                  onClick={() => handleDeleteZone(z.id, z.nom)}
                                  className="p-1.5 text-rose-600 hover:bg-rose-50 border border-[#141414] rounded-none hover:text-rose-700 transition-colors shadow-[2px_2px_0px_#141414]"
                                  title="Supprimer la Zone"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* SOUS-ONGLET 3 : SYSTÈME / RESET */}
              {adminSubTab === "system" && (
                <div className="border border-[#141414] rounded-none p-5 bg-zinc-50 flex flex-col gap-4">
                  <div className="flex items-start gap-3">
                    <Info className="w-5 h-5 text-orange-500 shrink-0 mt-0.5" />
                    <div>
                      <h3 className="font-bold text-xs text-[#141414] uppercase">DONNÉES DE TEST PRÉ-GÉNÉRÉES</h3>
                      <p className="text-[10px] text-zinc-600 leading-relaxed mt-1 font-sans">
                        Le serveur est configuré avec une base embarquée stockant la configuration de l'opération GKS Logistics à Bamako. La réinitialisation restaure les 17 agents originaux, les 4 agents BO, les 7 zones géographiques de Bamako ainsi que les 50 factures de test.
                      </p>
                    </div>
                  </div>

                  <div className="h-px bg-zinc-200 my-1" />

                  <div className="flex justify-between items-center flex-wrap gap-4">
                    <div>
                      <h4 className="font-bold text-xs text-zinc-800 uppercase">RÉINITIALISER AUX VALEURS D'USINE</h4>
                      <p className="text-[10px] text-zinc-500 mt-0.5 font-medium">Écrase l'état de la base pour repartir d'un jeu de données propre.</p>
                    </div>
                    <button
                      onClick={handleResetDB}
                      className="bg-rose-600 hover:bg-rose-700 text-white font-bold px-4 py-2 rounded-none border border-[#141414] text-xs transition-colors uppercase font-mono shadow-[2px_2px_0px_#141414]"
                    >
                      RÉINITIALISER LES DONNÉES
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* FOOTER */}
      <footer className="bg-[#141414] text-zinc-400 py-6 border-t border-zinc-800 shrink-0 mt-auto font-mono text-[10px]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <p className="font-bold text-zinc-300 uppercase tracking-widest">GKS LOGISTICS - MVP Plateforme de Distribution Bamako</p>
            <p className="mt-1">Prototype conçu pour Moov Africa Malitel - Élimination du Papier</p>
          </div>
          <div className="flex items-center gap-4 text-zinc-500 font-bold uppercase">
            <span>Développement MVP Last-Mile</span>
            <span>Localisation: Bamako, Mali</span>
          </div>
        </div>
      </footer>

      {/* DETAIL MODAL: INDIVIDUAL AGENT STATS */}
      {selectedAgentDetail && (
        <div className="fixed inset-0 z-50 bg-[#141414]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-none max-w-lg w-full p-6 shadow-[8px_8px_0px_#141414] border-2 border-[#141414] font-mono">
            <div className="flex justify-between items-center pb-3 border-b border-[#141414] border-dashed">
              <div>
                <h4 className="font-bold text-xs uppercase text-[#141414]">
                  {selectedAgentDetail.nom}
                </h4>
                <p className="text-[10px] text-zinc-500 font-bold uppercase tracking-wide mt-1">
                  PERFORMANCE & LISTE DES FACTURES ASSIGNÉES
                </p>
              </div>
              <button onClick={() => setSelectedAgentDetail(null)} className="p-1 text-zinc-500 hover:bg-zinc-100 rounded-none border border-[#141414]">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Performance Stats */}
            <div className="grid grid-cols-4 gap-3 mt-4 text-center">
              <div className="bg-zinc-50 p-3 rounded-none border border-zinc-200">
                <span className="text-[8px] font-bold text-zinc-400 uppercase tracking-widest block">Total</span>
                <span className="text-base font-extrabold text-zinc-800 font-mono">{selectedAgentDetail.total}</span>
              </div>
              <div className="bg-emerald-50 p-3 rounded-none border border-emerald-200">
                <span className="text-[8px] font-bold text-emerald-600 uppercase tracking-widest block">Succès</span>
                <span className="text-base font-extrabold text-emerald-700 font-mono">{selectedAgentDetail.distribuees}</span>
              </div>
              <div className="bg-rose-50 p-3 rounded-none border border-rose-200">
                <span className="text-[8px] font-bold text-rose-600 uppercase tracking-widest block">Échecs</span>
                <span className="text-base font-extrabold text-rose-700 font-mono">{selectedAgentDetail.non_distribuees}</span>
              </div>
              <div className="bg-zinc-900 text-amber-400 p-3 rounded-none border border-[#141414]">
                <span className="text-[8px] font-bold text-zinc-400 uppercase tracking-widest block">Taux</span>
                <span className="text-base font-extrabold font-mono">{selectedAgentDetail.taux_succes}%</span>
              </div>
            </div>

            {/* Invoices List */}
            <h5 className="font-bold text-[10px] text-zinc-500 uppercase tracking-wider mt-5 mb-2.5">Factures de la zone de l'agent</h5>
            <div className="max-h-60 overflow-y-auto border border-[#141414] rounded-none divide-y divide-zinc-200">
              {selectedAgentInvoices.length === 0 ? (
                <p className="text-center py-8 text-xs text-zinc-400 font-bold">AUCUNE FACTURE ASSIGNÉE À CET AGENT ACTUELLEMENT.</p>
              ) : (
                selectedAgentInvoices.map(f => (
                  <div key={f.id} className="p-3 hover:bg-zinc-50/50 transition-colors flex items-center justify-between text-xs gap-3 bg-white">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-3xs text-zinc-400 font-bold">{f.id}</span>
                        <span className="font-bold text-zinc-800 truncate block max-w-xxs font-sans">{f.nom_client}</span>
                      </div>
                      <p className="text-[10px] text-zinc-500 mt-1 leading-relaxed truncate font-sans font-medium">{[f.quartier, f.rue_porte].filter(Boolean).join(" - ")}</p>
                    </div>
                    <div className="shrink-0">
                      <span className={`inline-block px-2 py-0.5 rounded-none text-[8px] font-bold border ${getStatusBadgeClass(f.statut_distribution)}`}>
                        {f.statut_distribution.toUpperCase()}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <button
              onClick={() => setSelectedAgentDetail(null)}
              className="w-full bg-[#141414] hover:bg-zinc-800 text-white font-bold py-2.5 rounded-none text-xs border border-[#141414] shadow-[4px_4px_0px_#f97316] transition-all font-mono uppercase mt-5"
            >
              Fermer la vue d'agent
            </button>
          </div>
        </div>
      )}

      {/* DETAIL MODAL: DETAILED INVOICE HISTORY LOG */}
      {selectedInvoiceHistory && (
        <div className="fixed inset-0 z-50 bg-[#141414]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-none max-w-lg w-full p-6 shadow-[8px_8px_0px_#141414] border-2 border-[#141414] flex flex-col max-h-[90vh] font-mono">
            <div className="flex justify-between items-start pb-3 border-b border-[#141414] border-dashed shrink-0">
              <div>
                <span className="text-[8px] font-mono font-bold text-orange-500 uppercase tracking-widest bg-zinc-950 px-2 py-1 rounded-none border border-zinc-800">
                  JOURNAL DE SUIVI LOGISTIQUE
                </span>
                <h4 className="font-extrabold text-sm uppercase text-[#141414] mt-2.5">
                  Facture ID : {selectedInvoiceHistory.id}
                </h4>
                <p className="text-[10px] text-zinc-500 font-bold uppercase mt-1">
                  CLIENT : {selectedInvoiceHistory.nom_client}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => handleExportPDF(selectedInvoiceHistory)}
                  className="p-1.5 bg-orange-50 hover:bg-orange-500 hover:text-white text-orange-500 rounded-none border border-orange-500 transition-all flex items-center justify-center cursor-pointer"
                  title="Exporter au format PDF"
                >
                  <Printer className="w-4 h-4" />
                </button>
                <button onClick={() => setSelectedInvoiceHistory(null)} className="p-1.5 text-zinc-500 hover:bg-zinc-100 rounded-none border border-[#141414] flex items-center justify-center cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Timeline */}
            <div className="flex-1 overflow-y-auto py-4 pr-1 flex flex-col gap-4 text-xs">
              <div className="bg-zinc-50 p-3 border border-[#141414] text-[11px] font-sans flex flex-col gap-1.5 shrink-0">
                <div className="flex items-start gap-1.5">
                  <span className="font-mono font-bold text-zinc-400 uppercase text-[9px] w-24 shrink-0">Contact :</span>
                  <span className="font-bold text-zinc-800">{selectedInvoiceHistory.numero_appel || "Non renseigné"}</span>
                </div>
                {selectedInvoiceHistory.periode_facture && (
                  <div className="flex items-start gap-1.5">
                    <span className="font-mono font-bold text-zinc-400 uppercase text-[9px] w-24 shrink-0">Période :</span>
                    <span className="font-bold text-zinc-800">{selectedInvoiceHistory.periode_facture}</span>
                  </div>
                )}
                <div className="flex items-start gap-1.5">
                  <span className="font-mono font-bold text-zinc-400 uppercase text-[9px] w-24 shrink-0">Zone Logistique :</span>
                  <span className="font-bold text-zinc-800">
                    {zones.find(z => z.id === selectedInvoiceHistory.zone_id)?.nom.toUpperCase() || selectedInvoiceHistory.zone_id}
                  </span>
                </div>
                <div className="flex items-start gap-1.5">
                  <span className="font-mono font-bold text-zinc-400 uppercase text-[9px] w-24 shrink-0">Adresse :</span>
                  <span className="font-semibold text-zinc-700">{[selectedInvoiceHistory.quartier, selectedInvoiceHistory.rue_porte].filter(Boolean).join(" - ")}</span>
                </div>
                {selectedInvoiceHistory.nouvelle_adresse_bo && (
                  <div className="text-emerald-800 bg-emerald-50 border border-emerald-500 p-2 rounded-none mt-1">
                    <span className="font-mono font-bold text-emerald-600 block text-[9px] uppercase tracking-wide">ADRESSE CORRIGÉE (BACK-OFFICE) :</span>
                    <span className="font-extrabold text-xs">{selectedInvoiceHistory.nouvelle_adresse_bo}</span>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2 mt-2 pt-2 border-t border-zinc-200 border-dashed">
                  <div>
                    <span className="font-mono text-[9px] text-zinc-400 font-bold uppercase block">LIVRAISON :</span>
                    <span className={`inline-block px-1.5 py-0.5 mt-0.5 rounded-none text-[8px] font-bold border ${getStatusBadgeClass(selectedInvoiceHistory.statut_distribution)}`}>
                      {selectedInvoiceHistory.statut_distribution.toUpperCase()}
                    </span>
                  </div>
                  <div>
                    <span className="font-mono text-[9px] text-zinc-400 font-bold uppercase block">SUIVI BUREAU :</span>
                    <span className={`inline-block px-1.5 py-0.5 mt-0.5 rounded-none text-[8px] font-bold border ${getBOStatusBadgeClass(selectedInvoiceHistory.statut_correction_bo)}`}>
                      {selectedInvoiceHistory.statut_correction_bo.toUpperCase()}
                    </span>
                  </div>
                </div>
              </div>

              <h5 className="font-extrabold text-[9px] text-zinc-700 uppercase tracking-widest border-b border-[#141414] pb-1 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-orange-500" />
                HISTORIQUE DES ACTIONS & CHANGEMENTS
              </h5>

              {!selectedInvoiceHistory.history || selectedInvoiceHistory.history.length === 0 ? (
                <div className="py-8 text-center text-zinc-400 font-bold uppercase tracking-wide text-[10px]">
                  Aucun événement enregistré dans l'historique de cette facture.
                </div>
              ) : (
                <div className="relative border-l border-[#141414] ml-3 pl-4 py-1 flex flex-col gap-4">
                  {selectedInvoiceHistory.history.map((entry, idx) => {
                    const isSystem = entry.agent_role === "Système";
                    const isTerrain = entry.agent_role === "Terrain";
                    const isBO = entry.agent_role === "Back-Office";

                    let roleBadgeColor = "bg-zinc-100 text-zinc-700 border-zinc-300";
                    if (isTerrain) roleBadgeColor = "bg-orange-50 text-orange-800 border-orange-300";
                    if (isBO) roleBadgeColor = "bg-sky-50 text-sky-800 border-sky-300";

                    return (
                      <div key={idx} className="relative">
                        {/* Dot */}
                        <div className={`absolute -left-[21.5px] top-1.5 w-2.5 h-2.5 border border-[#141414] rounded-none ${
                          isSystem ? "bg-zinc-400" : isTerrain ? "bg-orange-500" : "bg-sky-500"
                        }`} />

                        <div className="flex flex-col gap-1 text-2xs">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-zinc-500 font-bold">
                              {new Date(entry.date).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                            </span>
                            <span className={`px-1.5 py-0.2 rounded-none text-[8px] font-extrabold uppercase border ${roleBadgeColor}`}>
                              {entry.agent_role.toUpperCase()} : {entry.agent_nom}
                            </span>
                          </div>

                          <div className="bg-zinc-50 border border-zinc-200 p-2 rounded-none">
                            <div className="flex items-center gap-1.5 flex-wrap text-[9px] text-zinc-500 font-bold uppercase border-b border-zinc-100 pb-1 mb-1">
                              <span>Statut :</span>
                              <span className="text-zinc-400 italic line-through font-normal">{entry.statut_precedent}</span>
                              <span className="text-zinc-800">➔</span>
                              <span className="text-zinc-900 font-extrabold">{entry.statut_nouveau}</span>
                            </div>
                            {entry.commentaire && (
                              <p className="text-zinc-700 italic font-sans text-xs mt-1 leading-snug">
                                "{entry.commentaire}"
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 mt-3 shrink-0">
              <button
                onClick={() => handleExportPDF(selectedInvoiceHistory)}
                className="bg-orange-500 hover:bg-orange-600 text-white font-bold py-2.5 rounded-none text-xs border border-[#141414] shadow-[4px_4px_0px_#141414] transition-all font-mono uppercase flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4.5 h-4.5" />
                <span>Exporter PDF</span>
              </button>
              <button
                onClick={() => setSelectedInvoiceHistory(null)}
                className="bg-[#141414] hover:bg-zinc-800 text-white font-bold py-2.5 rounded-none text-xs border border-[#141414] shadow-[4px_4px_0px_#f97316] transition-all font-mono uppercase cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE CONFIRMATION PERSONNALISÉE */}
      {customConfirm && (
        <div className="fixed inset-0 z-50 bg-[#141414]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-none max-w-md w-full p-6 shadow-[8px_8px_0px_#141414] border-2 border-[#141414] flex flex-col font-mono">
            <div className="flex items-center gap-3 pb-3 border-b border-[#141414] border-dashed">
              <div className={`p-2 border border-[#141414] rounded-none ${customConfirm.isDangerous ? "bg-rose-50 text-rose-600" : "bg-amber-50 text-amber-600"}`}>
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h4 className="font-extrabold text-xs uppercase text-[#141414] tracking-tight">
                  {customConfirm.title}
                </h4>
                <p className="text-[8px] text-zinc-400 font-bold uppercase tracking-widest mt-0.5">
                  Action irréversible
                </p>
              </div>
            </div>

            <div className="py-4">
              <p className="text-xs text-zinc-700 font-sans leading-relaxed">
                {customConfirm.message}
              </p>
              {customConfirm.isDangerous && (
                <div className="mt-3 bg-rose-50 border border-rose-300 p-2.5 rounded-none text-[9px] text-rose-800 leading-normal font-sans">
                  <strong>ATTENTION :</strong> Cette action supprimera définitivement les données correspondantes du système et modifiera l'état de l'opération GKS Logistics.
                </div>
              )}
            </div>

            <div className="flex gap-3 mt-2 shrink-0">
              <button
                onClick={() => setCustomConfirm(null)}
                className="flex-1 bg-white hover:bg-zinc-100 text-[#141414] font-bold py-2 rounded-none text-xs border border-[#141414] transition-all font-mono uppercase cursor-pointer"
              >
                Annuler
              </button>
              <button
                onClick={() => {
                  customConfirm.onConfirm();
                  setCustomConfirm(null);
                }}
                className={`flex-1 text-white font-bold py-2 rounded-none text-xs border border-[#141414] transition-all font-mono uppercase cursor-pointer shadow-[2px_2px_0px_#141414] ${
                  customConfirm.isDangerous
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-amber-500 hover:bg-amber-600"
                }`}
              >
                {customConfirm.actionLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
