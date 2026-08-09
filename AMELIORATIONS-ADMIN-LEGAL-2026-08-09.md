# Livrici — amélioration Admin & conformité juridique

Date de revue : 9 août 2026  
Version : candidate de production, **OFFICIAL_RELEASE=false**

> Ce document est un audit technique et réglementaire de préparation. Il ne remplace pas une consultation d’avocat, d’expert-comptable ou de fiscaliste, notamment pour les contrats partenaires, le statut des livreurs, DAC7/DSA et la fiscalité.

## 1. Espace administrateur amélioré

### Activité des comptes
- Ajout de `last_login_at` et `last_activity_at` pour tous les comptes.
- Dernière connexion enregistrée après authentification réussie.
- Dernière activité authentifiée actualisée au maximum une fois par minute par instance afin d’éviter les écritures excessives.
- Le tableau admin affiche : rôle, dernière connexion, dernière activité, présence récente, statut bloqué, restaurant associé et disponibilité livreur.
- Rafraîchissement automatique toutes les 30 secondes.
- Aucun historique détaillé des pages consultées n’est créé pour cette fonction.
- Les adresses IP ne sont pas affichées dans ce tableau.

### Dernières actions métier
- Ajout d’un flux admin fondé sur le journal `order_events` déjà utilisé pour la traçabilité des commandes.
- Il peut afficher les événements importants : création de commande, attribution livreur, changement de statut, pause/reprise, arrivée GPS, dépôt avec preuve et message de commande.
- Le flux ne renvoie pas les coordonnées GPS du journal et ne transforme pas l’application en outil de surveillance de navigation.

### Centre de conformité
Nouvelle rubrique **Admin → Conformité** avec :
- état des variables de production ;
- clés Stripe/webhooks ;
- SMTP ;
- double authentification admin ;
- informations légales ;
- médiateur ;
- registre RGPD ;
- revue AIPD/PIA géolocalisation ;
- DPA Railway ;
- revue DAC7 ;
- revue DSA ;
- droit de rétractation ;
- facturation électronique 2026 ;
- contrats partenaires ;
- contrôle du catalogue et des allergènes.

Le centre distingue désormais correctement les blocages de configuration et le catalogue non prêt.

## 2. Mentions légales

Le code sait maintenant afficher et contrôler avant sortie :
- dénomination sociale ;
- forme juridique ;
- capital social ;
- SIRET ;
- RCS ;
- RNE ;
- TVA intracommunautaire (ou mention adaptée si non applicable) ;
- siège social ;
- téléphone ;
- e-mail ;
- directeur de publication ;
- identité/adresse/téléphone de l’hébergeur ;
- médiateur et URL du médiateur.

**Reste à faire par Livrici :** saisir les valeurs exactes issues des documents à jour de la société. Ne pas mettre `OFFICIAL_RELEASE=true` avant cette étape.

Source officielle :
- Ministère de l’Économie — Mentions sur votre site internet : https://www.economie.gouv.fr/entreprises/developper-son-entreprise/innover-et-numeriser-son-entreprise/mentions-sur-votre-site-internet-les-obligations-respecter

## 3. Médiation de la consommation

Le médiateur et son site sont désormais des éléments contrôlés avant sortie officielle et sont affichés dans les mentions et CGV une fois configurés.

**Reste à faire :** désigner réellement un médiateur de la consommation référencé et renseigner son nom, ses coordonnées utiles et son site. Un simple texte générique n’est pas suffisant.

Source officielle :
- Ministère de l’Économie — Médiation de la consommation : https://www.economie.gouv.fr/mediation-conso/vous-etes-un-professionnel/vos-principales-obligations-0

## 4. Conditions de vente / information consommateur

Les pages ont été renforcées sur :
- identité et rôle des parties ;
- formation de la commande ;
- correction du panier avant paiement ;
- obligation de paiement ;
- prix, livraison, frais de service et pourboire avant validation ;
- confirmation sur support durable via e-mail ;
- indisponibilité et remboursement ;
- livraison/retrait ;
- annulation et rétractation ;
- informations alimentaires/allergènes ;
- classement de la plateforme ;
- obligations des partenaires ;
- réclamations et médiation ;
- droit applicable et preuve.

**Reste à faire :** faire valider juridiquement la répartition exacte des responsabilités et le modèle contractuel Livrici/restaurants/livreurs avant la vraie commercialisation.

## 5. Rétractation en ligne — règle applicable depuis le 19 juin 2026

Une page `/retractation` et une API dédiée ont été ajoutées :
- saisie du code de commande + e-mail ;
- déclaration libre facultative ;
- horodatage en base ;
- création d’un dossier admin ;
- accusé de réception durable par e-mail lorsque SMTP est actif ;
- anti-abus : 5 demandes/heure et déduplication sur 24 h ;
- le système n’affirme pas automatiquement que la demande est recevable : les exceptions liées aux denrées/prescriptions du Code de la consommation restent à apprécier.

Source officielle :
- Légifrance, Code de la consommation, art. L221-21 : https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000044563193

## 6. RGPD et activité administrateur

### Déjà présent/amélioré
- export des données du compte ;
- suppression du compte ;
- politique de confidentialité ;
- point de contact données personnelles ;
- accès selon les rôles ;
- limitation du journal admin aux horodatages et événements métier ;
- aucune collecte de pages consultées ajoutée ;
- géolocalisation du livreur limitée au besoin opérationnel de la course ;
- nettoyage des anciennes positions de présence lorsqu’un livreur passe hors ligne/bloqué/déconnecté.

### À documenter avant production
- registre des activités de traitement ;
- durées précises de conservation par catégorie de données ;
- sous-traitants et transferts internationaux ;
- base légale par finalité ;
- procédure demandes RGPD et violations de données ;
- nécessité ou non d’une AIPD/PIA pour la géolocalisation des livreurs ;
- DPA Railway et contrats avec les autres sous-traitants.

Sources officielles :
- CNIL — Géolocalisation et applications mobiles : https://www.cnil.fr/fr/geolocalisation-applications-mobiles-quelles-regles
- CNIL — AIPD : https://www.cnil.fr/fr/listes-des-traitements-pour-lesquels-une-aipd-est-requise-ou-non
- Railway — DPA / conformité : https://docs.railway.com/enterprise/compliance

## 7. Cookies / traceurs

La version auditée utilise les mécanismes nécessaires à la session, au panier et à la sécurité et ne contient pas, dans la configuration auditée, de plateforme publicitaire/analytique non essentielle nécessitant un bandeau de consentement spécifique.

**Important :** si Google Analytics, Meta Pixel, TikTok Pixel, publicité personnalisée ou un traceur non strictement nécessaire est ajouté plus tard, il faudra refaire la revue et mettre en place le consentement requis avant dépôt du traceur.

## 8. Transparence de plateforme et classement

Les mentions expliquent maintenant :
- le rôle d’intermédiaire de Livrici ;
- les principaux critères de tri/référencement ;
- les tris disponibles à l’utilisateur ;
- le fait que, dans cette version, un paiement restaurant n’achète pas une meilleure position publique.

Source officielle :
- DGCCRF — Obligations d’information des plateformes numériques : https://www.economie.gouv.fr/dgccrf/laction-de-la-dgccrf/les-enquetes-et-les-controles/les-obligations-dinformation-des-plateformes-numeriques

## 9. DSA / professionnels référencés

Livrici recueille déjà un SIRET valide dans les candidatures partenaires. Une revue DSA est néanmoins conservée comme étape manuelle car l’applicabilité précise, les éventuelles exemptions liées à la taille de l’entreprise et les obligations de traçabilité doivent être appréciées selon le statut réel de Livrici et son fonctionnement au moment de la sortie.

Source :
- Règlement (UE) 2022/2065 — Digital Services Act : https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX%3A32022R2065

## 10. DAC7 / obligations fiscales de plateforme

Une validation fiscale `DAC7_REVIEWED` est requise dans la checklist avant le feu vert juridique. Le code ne peut pas déterminer à lui seul si toutes les opérations/partenaires entrent dans le champ déclaratif ni accomplir les déclarations fiscales.

Source officielle :
- impots.gouv.fr — Économie collaborative et plateformes numériques / DPI-DAC7 : https://www.impots.gouv.fr/economie-collaborative-et-plateformes-numeriques

## 11. Facturation électronique 2026

Une étape `EINVOICING_2026_REVIEWED` a été ajoutée. Le calendrier applicable à Livrici et à ses partenaires doit être préparé avec la comptabilité et une plateforme agréée lorsque nécessaire.

Source officielle :
- impots.gouv.fr — Facturation électronique et plateformes agréées : https://www.impots.gouv.fr/facturation-electronique-et-plateformes-agreees

## 12. Stripe et sortie officielle

Aucune clé Stripe réelle n’est incluse dans le dépôt.

Avant `OFFICIAL_RELEASE=true`, il reste notamment à :
1. mettre les clés Stripe de test ;
2. tester paiements, échecs, annulations et remboursements ;
3. tester Stripe Connect restaurants/livreurs ;
4. tester les deux webhooks ;
5. configurer SMTP et vérifier les confirmations ;
6. compléter les informations légales ;
7. désigner le médiateur ;
8. vérifier le registre RGPD et l’AIPD ;
9. signer/confirmer le DPA Railway ;
10. revoir DAC7, DSA, e-facturation et contrats partenaires ;
11. valider les allergènes et le catalogue réel ;
12. seulement ensuite passer `LEGAL_COMPLIANCE_SIGNOFF=true`, puis `OFFICIAL_RELEASE=true`.

## 13. Tests réalisés sur cette version

- Test ciblé Admin/Juridique : **5/5 réussis**.
- Vérification de syntaxe Node des sources serveur/tests : réussie.
- JSON du dépôt : valides.
- Imports relatifs contrôlés : aucun fichier manquant.
- Suite globale Node : les tests sans dépendances externes passent ; les échecs restants dans l’environnement d’audit proviennent de paquets npm non installés (`express`, `google-auth-library`, `nodemailer`), et non d’assertions fonctionnelles échouées.

La compilation Vite et les tests qui importent ces dépendances doivent être relancés après `npm ci` dans GitHub Actions/Railway ou sur une machine avec accès normal à npm.
