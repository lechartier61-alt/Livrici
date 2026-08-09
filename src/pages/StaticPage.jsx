import Header from '../components/Header.jsx';
import Footer from '../components/Footer.jsx';
import { navigate } from '../services/router.js';

const legal = {
  name: import.meta.env.VITE_LEGAL_NAME || '',
  form: import.meta.env.VITE_LEGAL_FORM || '',
  capital: import.meta.env.VITE_LEGAL_CAPITAL || '',
  siret: import.meta.env.VITE_LEGAL_SIRET || '',
  rcs: import.meta.env.VITE_LEGAL_RCS || '',
  rne: import.meta.env.VITE_LEGAL_RNE || '',
  vat: import.meta.env.VITE_LEGAL_VAT || '',
  address: import.meta.env.VITE_LEGAL_ADDRESS || '',
  phone: import.meta.env.VITE_LEGAL_PHONE || '',
  director: import.meta.env.VITE_LEGAL_DIRECTOR || '',
  email: import.meta.env.VITE_LEGAL_EMAIL || 'contact@livrici.com',
  mediator: import.meta.env.VITE_LEGAL_MEDIATOR || '',
  mediatorUrl: import.meta.env.VITE_LEGAL_MEDIATOR_URL || '',
  hostName: import.meta.env.VITE_LEGAL_HOST_NAME || 'Railway Corporation',
  hostAddress: import.meta.env.VITE_LEGAL_HOST_ADDRESS || '548 Market St Suite 68956, San Francisco, California 94104, États-Unis',
  hostPhone: import.meta.env.VITE_LEGAL_HOST_PHONE || '+1 415 707 7675',
};
const ORDER_TERMS_VERSION = import.meta.env.VITE_ORDER_TERMS_VERSION || '2026-08-09';
const legalConfigured = ['name', 'form', 'capital', 'siret', 'rcs', 'rne', 'vat', 'address', 'phone', 'director', 'mediator', 'mediatorUrl']
  .every((key) => String(legal[key] || '').trim());
const legalValue = (value) => String(value || '').trim() || 'Information à configurer avant publication officielle';

const CONTENT = {
  mentions: {
    title: 'Mentions légales',
    intro: 'Informations relatives à l’éditeur, à l’hébergeur et au fonctionnement de la plateforme Livrici.',
    cards: [
      ['Éditeur du site', `${legalValue(legal.name)} · ${legalValue(legal.form)} · Capital social : ${legalValue(legal.capital)} · SIRET : ${legalValue(legal.siret)} · RCS : ${legalValue(legal.rcs)} · RNE : ${legalValue(legal.rne)} · TVA intracommunautaire : ${legalValue(legal.vat)} · Siège : ${legalValue(legal.address)} · Téléphone : ${legalValue(legal.phone)} · E-mail : ${legal.email} · Directeur de la publication : ${legalValue(legal.director)}.`],
      ['Hébergement', `${legal.hostName} · ${legal.hostAddress} · Téléphone : ${legal.hostPhone}. Livrici doit conserver à jour les informations de son contrat d’hébergement et de traitement des données.`],
      ['Rôle de Livrici', 'Livrici fournit une plateforme de mise en relation, de commande, de paiement et de suivi entre clients, restaurants partenaires et livreurs. Le restaurant identifié dans l’offre reste responsable de ses produits, de leur conformité, de l’hygiène et des informations alimentaires qu’il fournit.'],
      ['Classement et référencement', 'Par défaut, les restaurants actifs sont présentés selon l’ordre technique du catalogue. L’utilisateur peut appliquer les tris disponibles, notamment rapidité estimée, note, minimum de commande, frais de livraison ou nouveauté. Dans cette version, aucun paiement d’un restaurant ne lui achète une meilleure position dans le classement public.'],
      ['Professionnels référencés', 'Livrici demande notamment un SIRET et des coordonnées professionnelles lors de l’intégration des restaurants et livreurs. Les partenaires certifient l’exactitude de leurs informations. Des vérifications et justificatifs supplémentaires peuvent être demandés selon les obligations applicables à la plateforme.'],
      ['Propriété intellectuelle', 'La marque, le logo, le logiciel et les contenus propres à Livrici sont protégés. Les partenaires garantissent disposer des droits nécessaires sur les photos, marques, descriptions et autres contenus qu’ils fournissent.'],
      ['Réclamations et médiation', `Réclamations : ${legal.email}${legal.phone ? ` · ${legal.phone}` : ''}. Après une réclamation écrite préalable restée sans solution, le consommateur peut saisir ${legalValue(legal.mediator)}${legal.mediatorUrl ? ` · ${legal.mediatorUrl}` : ''}.`],
    ],
  },
  approach: {
    title: 'Notre approche',
    intro: 'Une livraison locale, claire et plus juste pour les clients, les restaurants et les livreurs.',
    cards: [
      ['Prix visibles', 'Les articles, remises, frais de livraison, frais de service et pourboires sont présentés avant validation.'],
      ['Restaurants locaux', 'Livrici met en avant les commerces disponibles dans la zone desservie et permet à l’utilisateur de choisir son mode de tri.'],
      ['Suivi utile', 'Les acteurs autorisés suivent la commande et le client peut partager un lien de suivi sécurisé. La position précise du livreur n’est utilisée que lorsque le suivi de la course le nécessite.'],
    ],
  },
  faq: {
    title: 'FAQ',
    intro: 'Les réponses essentielles sur les commandes, les paiements et les comptes.',
    cards: [
      ['Où Livrici est disponible ?', 'Les villes desservies sont indiquées au moment de saisir l’adresse et peuvent évoluer.'],
      ['Comment rejoindre Livrici ?', 'Un restaurant ou un livreur dépose une candidature. L’équipe vérifie ensuite le dossier avant de créer un accès professionnel.'],
      ['Comment fonctionne le paiement ?', 'Lorsque le paiement en ligne est activé, la carte est traitée par Stripe. Livrici ne reçoit ni ne conserve le numéro complet de la carte.'],
      ['Puis-je annuler ?', 'Le client peut annuler depuis son espace tant que le restaurant n’a pas accepté la commande lorsque cette option est proposée. Ensuite, les règles d’annulation et les éventuelles exceptions au droit de rétractation sont précisées dans les CGV.'],
    ],
  },
  courier: {
    title: 'Devenir livreur',
    intro: 'Déposez votre candidature pour rejoindre la zone de livraison Livrici.',
    cards: [
      ['Candidature', 'Renseignez vos coordonnées professionnelles, votre SIRET, votre véhicule et votre zone. Des justificatifs complémentaires peuvent être demandés avant activation.'],
      ['Courses', 'Une fois accepté, vous consultez les courses disponibles, l’historique et les gains depuis votre espace. La géolocalisation précise est utilisée pendant les courses lorsque le suivi ou la preuve opérationnelle le nécessite.'],
      ['Statut indépendant', 'Le livreur demeure responsable de son statut professionnel, de ses assurances, de ses déclarations fiscales et sociales et du respect de la réglementation applicable. Les conditions contractuelles partenaires doivent préciser les responsabilités de chacun.'],
    ],
  },
  soon: {
    title: 'Bientôt disponible',
    intro: 'De nouvelles zones et de nouveaux restaurants pourront être annoncés ici.',
    cards: [['Ouvertures à venir', 'Consultez régulièrement cette page pour connaître les prochaines disponibilités.']],
  },
  confidentialite: {
    title: 'Politique de confidentialité',
    intro: `Responsable du traitement : ${legalValue(legal.name)}. Livrici traite les données nécessaires aux comptes, candidatures, commandes, paiements, livraisons, sécurité et demandes de support.`,
    cards: [
      ['Données traitées', 'Identité et coordonnées, adresses, commandes, messages, avis, candidatures, informations professionnelles, données techniques de sécurité, horodatage de dernière connexion/activité authentifiée et position du livreur pendant une course lorsque nécessaire. Le panier et certaines préférences peuvent aussi rester dans le navigateur.'],
      ['Activité des comptes', 'L’administration peut voir la date de dernière connexion et un horodatage de dernière activité authentifiée afin de gérer les comptes, détecter les comptes inactifs et sécuriser le service. Livrici n’utilise pas cette fonction pour afficher un historique détaillé des pages consultées et n’expose pas les adresses IP dans ce tableau.'],
      ['Finalités et bases', 'Les données sont traitées selon la finalité : exécution du contrat et des commandes, mesures précontractuelles pour les candidatures, obligations légales et comptables, intérêts légitimes de sécurité et de prévention des abus, et consentement lorsqu’il est requis pour une fonctionnalité qui n’est pas strictement nécessaire.'],
      ['Géolocalisation', 'La position précise constitue une donnée personnelle. Pour les livreurs, Livrici limite son utilisation au besoin opérationnel de la livraison, du suivi et de certaines preuves de remise. Le simple statut disponible ne doit pas servir à constituer un historique permanent des déplacements. Les positions devenues inutiles doivent être supprimées ou rendues non identifiantes selon la politique de conservation.'],
      ['Destinataires et sous-traitants', 'Les données utiles sont limitées aux acteurs nécessaires à la commande. Le restaurant et le livreur concernés reçoivent les informations nécessaires à leur mission. Railway héberge l’application, Stripe traite les paiements/virements, le prestataire e-mail achemine les messages et OpenStreetMap fournit les données/tuiles cartographiques selon les fonctions utilisées.'],
      ['Transferts internationaux', 'Certains prestataires peuvent traiter des données hors de l’Espace économique européen. Livrici doit documenter les mécanismes juridiques applicables, notamment les accords de sous-traitance et garanties de transfert de ses prestataires.'],
      ['Conservation', 'Le compte est conservé pendant la relation avec Livrici puis supprimé ou anonymisé selon la demande et les obligations applicables. Les données contractuelles, comptables, de paiement, de preuve et de contentieux peuvent être archivées pendant les durées légales nécessaires. Les durées par traitement doivent être documentées dans le registre RGPD de Livrici.'],
      ['Vos droits', `Vous pouvez exporter ou supprimer votre compte depuis votre espace. Pour l’accès, la rectification, l’effacement, la limitation, l’opposition ou toute question relative aux données : ${legal.email}. Vous pouvez également introduire une réclamation auprès de la CNIL.`],
      ['Cookies et traceurs', 'Le cookie de session et les traceurs strictement nécessaires à l’authentification, au panier ou à la sécurité peuvent fonctionner sans consentement préalable. Aucun outil publicitaire ou analytique non essentiel n’est intégré dans cette version. Si Livrici ajoute ultérieurement des traceurs non nécessaires, un mécanisme de consentement devra être mis en place avant leur dépôt.'],
      ['Sécurité', 'Les mots de passe sont hachés, les sessions sont protégées, l’administration peut imposer une double authentification et les liens de suivi utilisent un jeton aléatoire. Les accès sont limités par rôle. Aucun système ne pouvant garantir un risque nul, toute anomalie doit être signalée rapidement au contact indiqué.'],
    ],
  },
  cgu: {
    title: 'Conditions générales de vente et d’utilisation',
    intro: `Conditions applicables aux commandes Livrici — version ${ORDER_TERMS_VERSION}.`,
    cards: [
      ['Identité et rôle des parties', `Le service est édité par ${legalValue(legal.name)}. Livrici organise la mise en relation, l’encaissement et le suivi. Le restaurant identifié dans le récapitulatif fournit les produits commandés et demeure responsable de leur conformité, de leur composition et des informations alimentaires déclarées.`],
      ['Formation de la commande', 'Avant le paiement, le client peut vérifier et corriger les produits, quantités, options, adresse, mode de livraison/retrait et prix. La validation du bouton indiquant clairement l’obligation de paiement forme la commande selon les conditions affichées. Une confirmation est adressée sur un support durable lorsque l’e-mail transactionnel est configuré.'],
      ['Prix et paiement', 'Les prix sont affichés en euros toutes taxes comprises lorsque la taxe est applicable. Le sous-total, les remises, la livraison, les frais de service et le pourboire sont présentés séparément avant paiement. Le paiement par carte est traité par Stripe ; Livrici ne conserve pas le numéro complet de la carte.'],
      ['Disponibilité et acceptation', 'Une commande peut être refusée si le restaurant est fermé, si un produit est indisponible, si l’adresse est hors zone ou si aucun livreur n’est disponible. En cas de paiement encaissé sans création définitive de la commande, le système doit demander le remboursement selon le flux Stripe configuré.'],
      ['Livraison et retrait', 'Le client fournit des coordonnées exactes et reste joignable. En livraison, il doit permettre l’accès à l’adresse indiquée et présenter le code de remise lorsque celui-ci est demandé. Les estimations horaires peuvent évoluer selon la préparation, le trafic et les conditions de livraison.'],
      ['Annulation, rétractation et remboursement', 'Les produits alimentaires préparés, personnalisés ou susceptibles de se détériorer rapidement ainsi que certaines prestations de restauration à date déterminée peuvent relever d’exceptions au droit de rétractation. Pour les biens ou services auxquels le droit légal de rétractation s’applique, Livrici doit permettre son exercice conformément aux règles en vigueur. Une annulation acceptée d’une commande payée entraîne une demande de remboursement ; le délai bancaire peut varier.'],
      ['Informations alimentaires et allergènes', 'Le restaurant ou vendeur professionnel doit fournir les informations alimentaires obligatoires applicables avant la conclusion de la vente à distance. Les allergènes doivent être clairement renseignés. Pour les produits préemballés, les informations réglementaires requises doivent être disponibles selon les règles applicables à la vente à distance.'],
      ['Compte et commande sans compte', 'La création d’un compte client peut être facultative selon le parcours proposé. Pour une commande sans compte, seules les informations nécessaires à la commande et à sa confirmation sont demandées. Les liens de suivi doivent rester confidentiels.'],
      ['Classement de la plateforme', 'Livrici explique dans ses mentions légales les principaux critères de classement et de référencement des restaurants ainsi que le caractère payant ou non d’un meilleur classement. Les tris choisis par l’utilisateur peuvent modifier l’ordre d’affichage.'],
      ['Professionnels partenaires', 'Les restaurants et livreurs garantissent l’exactitude de leurs informations professionnelles, le respect de leurs obligations légales, fiscales, sociales et assurantielles ainsi que la conformité de leurs produits ou services. Livrici peut demander des justificatifs et suspendre un accès en cas d’information incohérente ou de risque.'],
      ['Réclamations et médiation', `Les réclamations sont adressées à ${legal.email}${legal.phone ? ` ou ${legal.phone}` : ''}. Après une démarche écrite préalable restée sans solution, le consommateur peut saisir ${legalValue(legal.mediator)}${legal.mediatorUrl ? ` (${legal.mediatorUrl})` : ''}.`],
      ['Droit applicable et preuve', 'Le droit français s’applique sous réserve des règles impératives protégeant le consommateur. Les confirmations, la version des conditions acceptée, les événements techniques de commande et les preuves de paiement/livraison peuvent constituer des éléments de preuve, sans priver le consommateur de ses droits légaux.'],
    ],
  },
  notFound: {
    title: 'Page introuvable',
    intro: 'La page demandée n’existe pas.',
    cards: [['Retour', 'Revenez à l’accueil ou à votre tableau de bord.']],
  },
};

export default function StaticPage({ type = 'approach', session, onLogout }) {
  const page = CONTENT[type] || CONTENT.notFound;
  return (
    <div>
      <Header session={session} onLogout={onLogout} />
      <main className="static-page">
        <p className="eyebrow">Livrici</p>
        <h1>{page.title}</h1>
        <p className="lead">{page.intro}</p>
        {!legalConfigured && ['mentions', 'cgu', 'confidentialite'].includes(type) && (
          <div className="legal-configuration-warning" role="alert">
            Cette version est en préparation : complétez dans Railway toutes les informations juridiques réelles de l’entreprise et du médiateur avant d’activer la sortie officielle.
          </div>
        )}
        <div className="info-grid">
          {page.cards.map(([title, text]) => <article className="info-card" key={title}><h2>{title}</h2><p>{text}</p></article>)}
        </div>
        <button className="primary" onClick={() => navigate('/')}>Retour accueil</button>
      </main>
      <Footer />
    </div>
  );
}
