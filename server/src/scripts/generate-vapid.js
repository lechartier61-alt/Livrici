// Génère une paire de clés VAPID pour les notifications push.
// Usage : npm run push:keys  → copier les deux valeurs dans les variables d'env.
import webpush from 'web-push';
const keys = webpush.generateVAPIDKeys();
console.log('\nAjoutez ces variables à votre environnement (Railway → Variables) :\n');
console.log('VAPID_PUBLIC_KEY=' + keys.publicKey);
console.log('VAPID_PRIVATE_KEY=' + keys.privateKey);
console.log('VAPID_CONTACT=mailto:contact@livrici.com\n');
