# Configuration des webhooks Stripe Livrici

Livrici utilise deux destinations distinctes. Chaque destination fournit son propre secret `whsec_...`.

## 1. Événements du compte Livrici

URL :

```text
https://www.livrici.com/api/payment/webhook
```

Événements :

```text
payment_intent.succeeded
payment_intent.payment_failed
payment_intent.canceled
charge.refunded
charge.dispute.created
charge.dispute.updated
charge.dispute.closed
```

Variable Railway :

```env
STRIPE_WEBHOOK_SECRET=whsec_...
```

## 2. Événements des comptes Connect

URL :

```text
https://www.livrici.com/api/payment/connect-webhook
```

Configurer la destination pour les **comptes connectés**, puis sélectionner :

```text
account.updated
capability.updated
payout.failed
```

Variable Railway :

```env
STRIPE_CONNECT_WEBHOOK_SECRET=whsec_...
```

## Vérifications obligatoires

- envoyer un événement de test vers chaque URL ;
- vérifier une réponse HTTP 200 ;
- tester un paiement, un remboursement et un litige en mode test ;
- vérifier qu'un remboursement reprend les transferts restaurant/livreur ;
- ne jamais mettre les secrets `whsec_` dans GitHub ou le frontend.
