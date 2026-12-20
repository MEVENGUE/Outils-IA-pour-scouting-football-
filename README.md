<div align="center">

# X-SCOUT AI

![X-SCOUT Logo](Logo/X-scout%20logo.jpg)

**Recrutement football · profils datés, suivi, notes et comparaison**

[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=white)](https://react.dev/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.100+-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Python](https://img.shields.io/badge/Python-3.10+-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![OpenAI](https://img.shields.io/badge/OpenAI-GPT--4o--mini-412991?style=for-the-badge&logo=openai&logoColor=white)](https://openai.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)

X-SCOUT permet de rechercher un joueur, de comparer les fiches et de préparer un rapport de recrutement même sans accès à OpenAI.

[🚀 Démarrage rapide](#-démarrage-rapide) · [🎬 Démo](#-démo-vidéo) · [📸 Captures](#-aperçu-de-linterface) · [⚙️ Configuration](#-configuration) · [🔌 API](#-api-endpoints)

</div>

---

## 🎬 Démo vidéo

La vidéo et les captures suivantes montrent la version précédente. La nouvelle interface démarre dans **Explorer**.

<p align="center">
  <video src="docs/assets/x-scout-demo.mp4" width="920" autoplay loop muted playsinline controls>
    Votre navigateur ne peut pas lire cette vidéo. <a href="docs/assets/x-scout-demo.mp4">Télécharger la démo</a>.
  </video>
</p>

<p align="center"><em>Recherche joueur → Dashboard → Globe 3D → Rapports IA → Comparaison → Informations auteur</em></p>

---

## 📸 Aperçu de l’interface

<table>
  <tr>
    <td width="50%">
      <img src="docs/assets/02-player-dashboard.png" alt="Profil, statistiques et graphiques du joueur" />
      <p align="center"><strong>Dashboard joueur</strong><br/>Profil complet, KPIs et courbes de performance</p>
    </td>
    <td width="50%">
      <img src="docs/assets/03-globe-intelligence.png" alt="Carte des nationalités sur le globe 3D" />
      <p align="center"><strong>Globe 3D Intelligence</strong><br/>Cartographie interactive des joueurs indexés</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/assets/04-ai-reports.png" alt="Rapports de scouting générés par IA" />
      <p align="center"><strong>AI Reports</strong><br/>Rapports scouting exportables en PDF</p>
    </td>
    <td width="50%">
      <img src="docs/assets/05-compare-players.png" alt="Comparaison de joueurs côte à côte" />
      <p align="center"><strong>Compare Players</strong><br/>Analyse comparative multi-critères</p>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/assets/01-home-dashboard.png" alt="Vue d’ensemble X-SCOUT AI" width="920" />
  <br/>
  <strong>Interface</strong> · Menu latéral, recherche globale, copilote IA et indicateurs en temps réel
</p>

---

## ✨ Pourquoi X-SCOUT ?

| Capacité | Ce que vous obtenez |
|----------|---------------------|
| **Recherche intelligente** | Filtrage local par nom, club, pays ou poste, puis ajout explicite par nom |
| **Statistiques** | Buts, passes, matchs via API Transfermarkt `ceapi` (+ fallback FBref) |
| **IA Copilot** | Chat contextuel sur le joueur actif, rapports scouting structurés |
| **Globe des nationalités** | Projection orthographique interactive, sélections regroupées, zoom et clavier, sans WebGL |
| **Watchlist & Compare** | Suivi local, comparaison de deux profils, export CSV |
| **Document Center** | Analyse de PDF/texte côté client + enrichissement via `/ai` |
| **Talent Discovery** | Exploration de la base SQLite indexée |
| **UX premium** | Navigation responsive en français, raccourci Ctrl+K, React Query |

---

## 🏗️ Architecture

```mermaid
flowchart TB
  subgraph Client["Frontend (React 19 + Vite)"]
    UI[AppShell / Sidebar / Copilot]
    RQ[React Query]
    GLOBE[Globe 3D]
  end

  subgraph API["Backend (FastAPI)"]
    REST[REST API]
    AI[OpenAI Integration]
    DB[(SQLite players.db)]
  end

  subgraph Sources["Data Pipeline"]
    TM[Transfermarkt + ceapi stats]
    WIKI[Wikipedia / Wikidata]
    FBREF[FBref fallback]
  end

  UI --> RQ --> REST
  GLOBE --> REST
  REST --> AI
  REST --> DB
  REST --> TM
  REST --> WIKI
  REST --> FBREF
```

**Déploiement recommandé**

| Composant | Plateforme | Variable clé |
|-----------|------------|--------------|
| Frontend | [Vercel](https://vercel.com) | `VITE_API_URL` |
| Backend | [Railway](https://railway.com) | `OPENAI_API_KEY` |

---

## 🛠️ Stack technique

**Backend** · FastAPI · SQLite · BeautifulSoup · requests

**Frontend** · React 19 · TypeScript · Vite 6 · TanStack Query · Framer Motion · Recharts · Lucide · jsPDF · pdf.js · d3-geo

Le rapport par poste rapproche les données de club et les postes principaux des [archives m-mahadi](https://github.com/m-mahadi/top5-football-dataset/tree/8940299c2c56c2c0932d3caf292336f5e1689893/data/clean). Les comparaisons portent sur le sous-ensemble apparié, par championnat, saison et famille de postes, avec 900 minutes minimum et au moins dix autres joueurs par mesure. Le centile compte les valeurs inférieures et la moitié des ex æquo. Les taux demandent 100 passes, 30 duels, 20 duels aériens ou 20 dribbles tentés. Les volumes sont ramenés à 90 minutes. Ces références ne constituent pas une note globale.

Le copilote reprend la dernière période publique validée pour le joueur actif. Les notes et saisies locales ne sont pas jointes au chat. Une analyse par poste lancée explicitement sur une saisie porte sur les chiffres sélectionnés. Les réponses et le contexte sont temporaires. Le PDF reste disponible sans IA.

Le fond de carte et les coordonnées sont intégrés au site à partir des données [Natural Earth 5.1.2](https://github.com/nvkelso/natural-earth-vector/tree/v5.1.2/geojson), pays au 1:110 millions et points de libellés au 1:50 millions. Les repères montrent les nationalités des joueurs, pas les clubs.

---

## 🚀 Démarrage rapide

### Prérequis

- Python **3.10+**
- Node.js **24** (version testée)
- Pour les seules fonctions IA, une clé API OpenAI ([platform.openai.com](https://platform.openai.com/api-keys))

### 1. Cloner le dépôt

```bash
git clone https://github.com/MEVENGUE/Outils-IA-pour-scouting-football-.git
cd Outils-IA-pour-scouting-football-
```

### 2. Backend

```bash
cd backend
pip install -r requirements.txt
# Facultatif pour les fonctions IA uniquement
cp ../.env.example ../.env
python3 -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Health check : [http://127.0.0.1:8000/health](http://127.0.0.1:8000/health)  
Swagger : [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

Application : [http://localhost:5173](http://localhost:5173)

### 4. Premier test

1. Ouvrir **Explorer**, saisir `mbappe` puis appuyer sur Entrée pour consulter la fiche unique.
2. Marquer deux joueurs avec l’étoile. Dans **Joueurs suivis**, les sélectionner pour comparer leurs profils ou exporter la liste au format CSV.
3. Ajouter une observation sur une fiche et ouvrir **Rapport**. Le PDF ne reprend les notes que si la case correspondante est cochée.

Une base vide est initialisée avec les sept fiches du 11 décembre 2025 de `backend/scraping/players.db`. Ces données sont historiques. Le club et la valeur de marché sont ceux de la fiche. Les statistiques non vérifiables restent à `null`. Une base contenant déjà des joueurs est conservée. Le bouton **Rechercher en ligne** interroge les sources publiques. Entrée ouvre un résultat local unique ou lance une recherche si le filtre ne renvoie rien. **Actualiser en ligne** lance une nouvelle collecte. La couverture dépend des sources disponibles et des homonymes.

Les notes, les résumés de documents et le suivi sont propres au navigateur. Les notes ne sont pas envoyées à l’IA. L’analyse d’un document transmet à OpenAI son nom et les 12 000 premiers caractères extraits. Les rapports locaux ne nécessitent aucune clé.

### Tests

Depuis la racine, dans deux terminaux distincts.

```bash
cd backend
python -m pip install -r requirements-test.txt
python -m pytest -q
```

```bash
cd frontend
npm ci
npm test
npm run lint
npm run build
```

---

## ⚙️ Configuration

### Variables d’environnement

| Variable | Où | Description |
|----------|-----|-------------|
| `OPENAI_API_KEY` | Backend (`.env` ou Railway) | Rapports IA, copilote et analyse documentaire |
| `VITE_API_URL` | Frontend (`.env` ou Vercel) | URL du backend (ex. `https://votre-api.railway.app`) |

Pour le **backend**, créer `.env` à la racine du dépôt.

```env
OPENAI_API_KEY=sk-...
```

Pour le **frontend**, créer `frontend/.env.local`.

```env
VITE_API_URL=http://127.0.0.1:8000
```

En production, configurer uniquement le service backend avec la clé. Le site Vercel utilise par défaut le domaine Railway du projet, surchargeable par `VITE_API_URL`. En développement, la cible par défaut reste 127.0.0.1:8000. Les rapports reposent sur les données du serveur. L’analyse IA est lancée sur demande et la réponse est enregistrée avec le profil. Le serveur limite les appels du modèle par processus.

Sur une instance sans volume persistant, les ajouts peuvent disparaître au redéploiement. La variable serveur facultative `XSCOUT_INITIAL_PLAYERS` reçoit le tableau JSON des profils à reprendre en conservant leurs identifiants si la base est vide. En son absence, l’archive du dépôt est utilisée.

> La clé OpenAI ne doit **jamais** être exposée côté frontend. Seul le backend appelle OpenAI.

### Vérification

```bash
curl http://127.0.0.1:8000/health
# {"status":"healthy","database":"connected","openai":"configured"}
```

---

## 🧭 Modules de l’application

| Vue | Description |
|-----|-------------|
| **Explorer** | Recherche locale, filtre club, tri et ajout de joueurs |
| **Fiche joueur** | Profil, source, statistiques disponibles et notes |
| **Carte 3D** | Nationalités connues et accès aux fiches |
| **Rapports** | Synthèse factuelle, export PDF et analyse IA facultative |
| **Joueurs suivis** | Sélection locale, tri et export CSV |
| **Comparer** | Valeurs et performances disponibles de deux profils |
| **Statistiques** | Classements par indicateur, période et championnat, en totaux ou par 90 minutes |
| **Documents** | Analyse de documents sur demande |
| **À propos** | FRANCK MEVENGUE, créateur du projet |

### Statistiques par poste

Sur la fiche, choisir une compétition et une saison, puis le rôle à étudier. Les priorités, les pistes d’observation et l’analyse IA s’adaptent au rôle choisi. Le PDF par poste est distinct du rapport général. Les taux conservent leur dénominateur, même quand les volumes sont ramenés à 90 minutes. Sans minutes vérifiées, le calcul par 90 est désactivé.

* **Clubs** · Le navigateur consulte directement les [archives de m-mahadi](https://github.com/m-mahadi/top5-football-dataset/tree/8940299c2c56c2c0932d3caf292336f5e1689893/data/clean) pour 2024/25 et 2025/26. Les chiffres individuels proviennent de Sofascore. La possession collective vient de FBref pour la même équipe, le même championnat et la même saison. Aucun nom recherché n’est envoyé à GitHub. Ces données sont proposées pour la recherche et la formation. Vérifier les conditions des fournisseurs avant une réutilisation commerciale.
* **Sélections** · [World Cup 2026 Analytics Platform by Hesham El Alamy](https://github.com/Alamyy/Worldcup26) d’après les rapports du FIFA Training Centre, adapté sous [CC BY 4.0](frontend/public/data/worldcup26-LICENSE.txt). La commande `python scripts/build_worldcup.py --check` vérifie les agrégats par joueur. Les duels aériens et physiques restent séparés. Cette source ne fournit ni minutes ni passes décisives.
* **Fiche et saisie** · Les données de la fiche sont distinctes des archives. Une saisie manuelle par joueur peut être enregistrée dans ce navigateur pour un match ou une autre saison. Seule une demande explicite d’analyse transmet le nom, le poste étudié et les statistiques de la période choisie au service IA. Les notes personnelles en sont exclues. Exporter le PDF pour conserver l’analyse par poste après la session.

Un changement d’équipe ou une homonymie demande confirmation sur la fiche. Le classement automatique écarte les cas ambigus. Les données manquantes sont omises ou indiquées par « N/D ».

---

## 📁 Structure du projet

```
Outils-IA-pour-scouting-football-/
├── backend/
│   ├── main.py              # API FastAPI
│   ├── database.py          # SQLite + upsert joueurs
│   └── scraping/scraper.py  # Pipeline TM / FBref / Wikidata
├── frontend/
│   ├── src/
│   │   ├── layout/          # AppShell, Sidebar, Copilot, TopBar
│   │   ├── features/        # dashboard, globe, reports, compare…
│   │   ├── api/             # client HTTP + React Query hooks
│   │   └── context/         # état global application
│   └── public/x-scout-logo.jpg
├── docs/assets/             # captures & démo README
├── Logo/                    # logo officiel
├── vercel.json              # déploiement frontend
└── railway.json             # déploiement backend
```

---

## 🔌 API Endpoints

| Méthode | Route | Rôle |
|---------|-------|------|
| `GET` | `/health` | Statut API, DB, OpenAI |
| `POST` | `/scrape-player` | Import depuis les sources externes, sans appel IA |
| `GET` | `/players` | Liste / filtres (nom, pays, poste, âge) |
| `GET` | `/players/{id}` | Joueur par ID |
| `GET` | `/player-by-name/{name}` | Recherche partielle |
| `GET` | `/countries` | Pays des joueurs indexés |
| `GET` | `/analytics/player-stats` | Agrégats statistiques |
| `POST` | `/players/{id}/report` | Génération IA à partir de la fiche en base, réutilisée jusqu’à son actualisation |
| `POST` | `/ai` | Proxy Copilot / analyse documentaire |

**Exemple de recherche d’un joueur en ligne**

```bash
curl -X POST http://127.0.0.1:8000/scrape-player \
  -H "Content-Type: application/json" \
  -d '{"player_name": "Kylian Mbappé"}'
```

Documentation interactive : `/docs`

---

## 🎨 Pipeline de données

1. La **normalisation du nom** permet de comparer les noms sans tenir compte de la casse ni des accents.
2. **Transfermarkt** fournit le profil, le club, la valeur marchande et la photo.
3. Les **statistiques de la saison** proviennent de Transfermarkt quand elles sont accessibles.
4. **FBref** intervient si les données sont accessibles.
5. **Wikipédia et Wikidata** complètent l’identité du joueur et, si possible, les matchs et buts par saison de championnat.
6. **OpenAI** génère une analyse sur demande uniquement.

---

## 🐛 Dépannage

| Problème | Solution |
|----------|----------|
| Backend inaccessible | Vérifier port `8000`, utiliser `python3` si `python` absent |
| Frontend sans données | Contrôler `VITE_API_URL` et CORS backend |
| OpenAI `unconfigured` | Définir `OPENAI_API_KEY` dans `.env` |
| Scraping lent / timeout | Transfermarkt peut limiter les requêtes. Réessayer après quelques secondes. |
| Stats manquantes | Vérifier logs `stats_source` dans la réponse API |
| DB corrompue | Sauvegarder et diagnostiquer la base de travail dans `data/`. Préserver l’archive de démarrage. |

---

## 🤝 Contribution

1. Fork du projet  
2. Branche feature : `git checkout -b feature/ma-fonctionnalite`  
3. Commit : `git commit -m 'Add: description claire'`  
4. Push + Pull Request  

---

## 👨‍💻 Auteur

<p align="center">
  <img src="docs/assets/06-author.png" alt="Présentation de FRANCK MEVENGUE" width="640" />
</p>

**FRANCK MEVENGUE**, créateur et développeur de X-SCOUT AI

[![GitHub](https://img.shields.io/badge/GitHub-MEVENGUE-181717?style=flat-square&logo=github)](https://github.com/MEVENGUE/Outils-IA-pour-scouting-football-)

---

## 🙏 Remerciements

Transfermarkt · Wikipedia · Wikidata · OpenAI · Natural Earth · d3-geo · Recharts · FastAPI

---

<div align="center">

**Fait avec passion pour le football et la data**

⭐ Un star sur le repo aide à faire découvrir X-SCOUT !

</div>
