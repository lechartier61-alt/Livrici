import { useEffect, useMemo, useState } from 'react';
import Header from '../components/Header.jsx';
import { Field } from '../components/Form.jsx';
import { CartOptions, cartSubtotal } from '../components/Cart.jsx';
import { euro, initials } from '../services/format.js';
import { navigate } from '../services/router.js';
import { toast } from '../components/Toast.jsx';
import { api } from '../services/api.js';
import { getRestaurantStatus } from '../services/hours.js';
import StripeCardForm from '../components/StripeCardForm.jsx';
import { useMediaSource } from '../components/RestaurantMedia.jsx';

const TIP_PRESETS = [0, 1, 2, 3, 5];
const ORDER_TERMS_VERSION = import.meta.env.VITE_ORDER_TERMS_VERSION || '2026-08-09';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NOTE_MAX = 800;
const CHECKOUT_STEPS = [
  { slug: 'planification', label: 'Planification', compact: 'Quand ?' },
  { slug: 'identification', label: 'Coordonnées', compact: 'Vous' },
  { slug: 'livraison', label: 'Adresse', compact: 'Adresse' },
  { slug: 'instructions', label: 'Instructions', compact: 'Notes' },
  { slug: 'recapitulatif', label: 'Vérification', compact: 'Vérifier' },
  { slug: 'paiement', label: 'Paiement', compact: 'Payer' },
];

function checkoutDraftKey(restaurantId) {
  return `livrici-checkout-draft-${restaurantId || 'panier'}`;
}

function loadCheckoutDraft(restaurantId) {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(checkoutDraftKey(restaurantId)) || 'null');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export default function CheckoutPage({ routeParts = [], state, actions, session, onLogout, cart, setCart, mode, setMode }) {
  const demoAllowed = import.meta.env.DEV;
  const restaurant = state.restaurants.find((item) => item.id === cart.restaurantId);
  const restaurantLogo = useMediaSource(restaurant?.logoMediaId, restaurant?.logoUrl);
  const stored = loadCheckoutDraft(cart.restaurantId);
  const initialIdentity = splitCustomerName(session?.name || '');
  const savedAddresses = session?.savedAddresses || [];

  const requestedStep = routeParts[1] || 'planification';
  const currentIndex = Math.max(0, CHECKOUT_STEPS.findIndex((item) => item.slug === requestedStep));
  const currentStep = CHECKOUT_STEPS[currentIndex] || CHECKOUT_STEPS[0];

  const [selectedMode, setSelectedMode] = useState(stored.mode === 'pickup' ? 'pickup' : stored.mode === 'delivery' ? 'delivery' : mode);
  const [firstName, setFirstName] = useState(stored.firstName || initialIdentity.firstName);
  const [lastName, setLastName] = useState(stored.lastName || initialIdentity.lastName);
  const [phone, setPhone] = useState(stored.phone || session?.phone || '');
  const [guestEmail, setGuestEmail] = useState(stored.guestEmail || '');
  const [termsAccepted, setTermsAccepted] = useState(Boolean(stored.termsAccepted));
  const [address, setAddress] = useState(stored.address || savedAddresses[0]?.address || state.settings.defaultAddress || '');
  const [restaurantNote, setRestaurantNote] = useState(stored.restaurantNote || '');
  const [courierNote, setCourierNote] = useState(stored.courierNote || savedAddresses[0]?.instructions || '');
  const [tip, setTip] = useState(Number(stored.tip || 0));
  const [scheduleMode, setScheduleMode] = useState(stored.scheduleMode === 'later' ? 'later' : 'asap');
  const [scheduleAt, setScheduleAt] = useState(stored.scheduleAt || '');
  const [promoInput, setPromoInput] = useState(stored.promoInput || '');
  const [appliedPromo, setAppliedPromo] = useState(stored.appliedPromo || null);
  const [promoError, setPromoError] = useState('');
  const [promoChecking, setPromoChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [payCfg, setPayCfg] = useState({ enabled: false, publishableKey: null });
  const [driverCapacity, setDriverCapacity] = useState({ loading: selectedMode === 'delivery' && scheduleMode === 'asap', available: selectedMode !== 'delivery' || scheduleMode === 'later', onlineCount: 0, superCount: 0 });

  const subtotal = useMemo(() => cartSubtotal(cart), [cart]);

  useEffect(() => {
    if (setMode && mode !== selectedMode) setMode(selectedMode);
  }, [mode, selectedMode, setMode]);

  useEffect(() => {
    if (!session) return;
    const identity = splitCustomerName(session.name || '');
    setFirstName((value) => value || identity.firstName);
    setLastName((value) => value || identity.lastName);
    setPhone((value) => value || session.phone || '');
    if (!address && session.savedAddresses?.[0]?.address) setAddress(session.savedAddresses[0].address);
  }, [session, address]);

  useEffect(() => {
    try {
      sessionStorage.setItem(checkoutDraftKey(cart.restaurantId), JSON.stringify({
        mode: selectedMode,
        firstName,
        lastName,
        phone,
        guestEmail,
        address,
        restaurantNote,
        courierNote,
        tip,
        scheduleMode,
        scheduleAt,
        promoInput,
        appliedPromo,
        termsAccepted,
      }));
    } catch {
      // Le tunnel reste utilisable même si le stockage du navigateur est indisponible.
    }
  }, [cart.restaurantId, selectedMode, firstName, lastName, phone, guestEmail, address, restaurantNote, courierNote, tip, scheduleMode, scheduleAt, promoInput, appliedPromo, termsAccepted]);

  useEffect(() => {
    if (currentStep.slug === 'paiement') api.paymentConfig().then(setPayCfg).catch(() => {});
  }, [currentStep.slug]);

  useEffect(() => {
    if (selectedMode !== 'delivery' || scheduleMode === 'later') {
      setDriverCapacity({ loading: false, available: true, onlineCount: 0, superCount: 0 });
      return undefined;
    }
    let active = true;
    const refresh = () => api.driverAvailability()
      .then((data) => { if (active) setDriverCapacity({ loading: false, ...data }); })
      .catch(() => { if (active) setDriverCapacity((old) => ({ ...old, loading: false, available: false })); });
    setDriverCapacity((old) => ({ ...old, loading: true }));
    refresh();
    const timer = window.setInterval(refresh, 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, [selectedMode, scheduleMode]);

  async function applyPromo() {
    const code = promoInput.trim().toUpperCase();
    if (!code || promoChecking) return;
    setPromoChecking(true);
    setPromoError('');
    try {
      const found = await api.validatePromo(code, restaurant?.id);
      setAppliedPromo(found);
      toast.success(`Code ${found.code} appliqué !`);
    } catch (err) {
      setPromoError(err.message || 'Code invalide ou expiré.');
    } finally {
      setPromoChecking(false);
    }
  }

  const promoDiscount = appliedPromo
    ? appliedPromo.type === 'percent'
      ? Math.round(subtotal * appliedPromo.value / 100 * 100) / 100
      : Math.min(appliedPromo.value, subtotal)
    : 0;
  const delivery = selectedMode === 'delivery' && subtotal > 0 ? Number(restaurant?.deliveryFee || 0) : 0;
  const tipValue = selectedMode === 'delivery' ? Number(tip || 0) : 0;
  const serviceFee = Math.max(0, Number(state.settings?.serviceFee || 0));
  const total = Math.round((Math.max(0, subtotal + delivery - promoDiscount) + tipValue + serviceFee) * 100) / 100;
  const minOrder = Number(restaurant?.minOrder || 0);
  const belowMin = minOrder > 0 && subtotal < minOrder;
  const status = restaurant ? getRestaurantStatus(restaurant) : null;
  const closedNow = scheduleMode === 'asap' && status && !status.isOpen;
  const scheduledFor = scheduleMode === 'later' && scheduleAt ? new Date(scheduleAt) : null;
  const scheduleInvalid = scheduleMode === 'later' && (!scheduleAt || !scheduledFor || Number.isNaN(scheduledFor.getTime()) || scheduledFor.getTime() <= Date.now());
  const platformClosed = state.settings?.platformOpen === false;
  const noDriver = selectedMode === 'delivery' && scheduleMode === 'asap' && !driverCapacity.loading && !driverCapacity.available;
  const phoneValid = phone.replace(/\D/g, '').length >= 9;
  const identityValid = firstName.trim().length >= 2 && lastName.trim().length >= 2 && phoneValid;
  const addressValid = selectedMode !== 'delivery' || address.trim().length >= 5;
  const emailValid = Boolean(session) || EMAIL_RE.test(guestEmail.trim());
  const contactValid = identityValid && emailValid;
  const planValid = !platformClosed && !closedNow && !scheduleInvalid;
  const deliveryValid = addressValid && !noDriver && !driverCapacity.loading;
  const recapValid = termsAccepted && !belowMin && cart.items.length > 0;
  const canOrder = planValid && contactValid && deliveryValid && recapValid;

  if (!restaurant || !cart.items.length) {
    return (
      <div>
        <Header session={session} onLogout={onLogout} />
        <main className="checkout-page checkout-empty">
          <div className="checkout-panel checkout-empty__card">
            <span className="checkout-empty__icon">🛍️</span>
            <h1>Votre panier est vide</h1>
            <p>Ajoutez des plats avant de commencer votre commande.</p>
            <button className="primary" onClick={() => navigate('/')}>Voir les restaurants</button>
          </div>
        </main>
      </div>
    );
  }

  function stepPath(index) {
    return `/checkout/${CHECKOUT_STEPS[Math.max(0, Math.min(index, CHECKOUT_STEPS.length - 1))].slug}`;
  }

  function goBack() {
    if (currentIndex === 0) navigate(`/restaurants/${restaurant.slug}`);
    else navigate(stepPath(currentIndex - 1));
  }

  function openAuthentication(path) {
    try { sessionStorage.setItem('livrici-after-auth', '/checkout/identification'); } catch {}
    navigate(path);
  }

  function continueFlow() {
    if (currentStep.slug === 'planification') {
      if (platformClosed) return toast.error('Livrici est temporairement fermé.');
      if (closedNow) return toast.error(`Le restaurant est fermé actuellement. Choisissez une commande programmée.`);
      if (scheduleInvalid) return toast.error('Choisissez une date et une heure à venir.');
    }
    if (currentStep.slug === 'identification' && !contactValid) {
      return toast.error(`Complétez votre prénom, votre nom, votre téléphone${session ? '' : ' et votre e-mail'}.`);
    }
    if (currentStep.slug === 'livraison') {
      if (!addressValid) return toast.error('Ajoutez une adresse de livraison complète.');
      if (driverCapacity.loading) return toast.error('Patientez pendant la vérification des livreurs.');
      if (noDriver) return toast.error('Aucun livreur n’est disponible maintenant. Vous pouvez programmer la commande.');
    }
    if (currentStep.slug === 'recapitulatif') {
      if (belowMin) return toast.error(`Le minimum de commande est de ${euro(minOrder)}.`);
      if (!termsAccepted) return toast.error('Acceptez les conditions de commande pour continuer.');
    }
    navigate(stepPath(currentIndex + 1));
  }

  async function placeOrder(method, paymentIntentId = null, checkoutToken = null) {
    if (submitting) return;
    setSubmitting(true);
    const orderPayload = {
      restaurantId: restaurant.id,
      customerName: `${firstName.trim()} ${lastName.trim()}`,
      phone: phone.trim(),
      address: selectedMode === 'delivery' ? address.trim() : 'Retrait au restaurant',
      restaurantNote: restaurantNote.trim(),
      courierNote: selectedMode === 'delivery' ? courierNote.trim() : '',
      mode: selectedMode,
      items: cart.items,
      promoCode: appliedPromo?.code || null,
      tip: tipValue,
      scheduledFor: scheduledFor ? scheduledFor.toISOString() : null,
      paymentMethod: method,
      paymentIntentId,
      checkoutToken,
      email: !session ? guestEmail.trim().toLowerCase() : undefined,
      termsAccepted: true,
      termsVersion: ORDER_TERMS_VERSION,
    };
    try {
      const order = await actions.createOrder(orderPayload);
      try { sessionStorage.removeItem(checkoutDraftKey(cart.restaurantId)); } catch {}
      setCart({ restaurantId: null, items: [] });
      toast.success('Commande envoyée !');
      navigate(`/commande/confirmation?code=${order.code}${order.trackingToken ? `&token=${encodeURIComponent(order.trackingToken)}` : ''}`);
    } catch (err) {
      setSubmitting(false);
      toast.error(err.message || 'Impossible de créer la commande.');
    }
  }

  const miniSummary = (
    <OrderSummary
      restaurant={restaurant}
      restaurantLogo={restaurantLogo}
      cart={cart}
      subtotal={subtotal}
      delivery={delivery}
      serviceFee={serviceFee}
      tipValue={tipValue}
      promoDiscount={promoDiscount}
      appliedPromo={appliedPromo}
      total={total}
      mode={selectedMode}
      compact={currentStep.slug !== 'recapitulatif'}
    />
  );

  return (
    <div className="checkout-flow-view">
      <Header session={session} onLogout={onLogout} />
      <main className="checkout-flow-page">
        <header className="checkout-flow-header">
          <button type="button" className="checkout-flow-back" onClick={goBack}>← Retour</button>
          <div className="checkout-flow-heading">
            <p>Commande chez {restaurant.name}</p>
            <h1>{stepTitle(currentStep.slug, selectedMode)}</h1>
            <span>{stepSubtitle(currentStep.slug, selectedMode)}</span>
          </div>
          <CheckoutProgress currentIndex={currentIndex} onStep={(index) => {
            if (index < currentIndex) navigate(stepPath(index));
          }} />
        </header>

        <details className="checkout-flow-mobile-summary">
          <summary><span>Votre commande</span><strong>{euro(total)}</strong></summary>
          {miniSummary}
        </details>

        <div className="checkout-flow-layout">
          <section className="checkout-flow-main">
            {currentStep.slug === 'planification' && (
              <StepCard icon="🕒" eyebrow="Étape 1 sur 6">
                <div className="checkout-flow-choice-grid">
                  <ChoiceCard
                    active={selectedMode === 'delivery'}
                    icon="🛵"
                    title="Livraison"
                    text={`Livré à votre adresse${restaurant.deliveryFee ? ` · ${euro(restaurant.deliveryFee)}` : ''}`}
                    onClick={() => setSelectedMode('delivery')}
                  />
                  <ChoiceCard
                    active={selectedMode === 'pickup'}
                    icon="🏪"
                    title="À emporter"
                    text="Retrait directement au restaurant"
                    onClick={() => setSelectedMode('pickup')}
                  />
                </div>

                <div className="checkout-flow-block">
                  <h2>Quand souhaitez-vous votre commande ?</h2>
                  <div className="checkout-flow-time-grid">
                    <ChoiceCard
                      active={scheduleMode === 'asap'}
                      icon="⚡"
                      title="Au plus vite"
                      text={status?.isOpen ? status.label : 'Selon la disponibilité du restaurant'}
                      onClick={() => setScheduleMode('asap')}
                    />
                    <ChoiceCard
                      active={scheduleMode === 'later'}
                      icon="📅"
                      title="Planifier"
                      text="Choisir une date et une heure"
                      onClick={() => setScheduleMode('later')}
                    />
                  </div>
                  {scheduleMode === 'later' && (
                    <Field label="Date et heure" required>
                      <input type="datetime-local" min={localDateTimeMin()} value={scheduleAt} onChange={(event) => setScheduleAt(event.target.value)} required />
                    </Field>
                  )}
                  {scheduleInvalid && <InlineAlert>Choisissez une date et une heure à venir.</InlineAlert>}
                  {closedNow && <InlineAlert>Le restaurant est fermé actuellement. Sélectionnez « Planifier » pour continuer.</InlineAlert>}
                  {platformClosed && <InlineAlert>Livrici est temporairement fermé.</InlineAlert>}
                </div>
              </StepCard>
            )}

            {currentStep.slug === 'identification' && (
              <StepCard icon="👤" eyebrow="Étape 2 sur 6">
                {session ? (
                  <div className="checkout-flow-account-card">
                    <span>{initials(session.name || 'Client')}</span>
                    <div><small>Connecté avec</small><strong>{session.name}</strong><p>{session.email}</p></div>
                    <b>✓</b>
                  </div>
                ) : (
                  <div className="checkout-flow-auth-options">
                    <button type="button" className="checkout-flow-auth-button" onClick={() => openAuthentication('/login')}>
                      <span>🔐</span><div><strong>Se connecter</strong><small>Retrouver vos adresses et commandes</small></div><b>→</b>
                    </button>
                    <button type="button" className="checkout-flow-auth-button" onClick={() => openAuthentication('/register')}>
                      <span>✨</span><div><strong>Créer un compte</strong><small>Plus rapide pour les prochaines commandes</small></div><b>→</b>
                    </button>
                    <div className="checkout-flow-or"><span>ou continuer sans compte</span></div>
                  </div>
                )}

                <div className="checkout-flow-fields checkout-flow-fields--two">
                  <Field label="Prénom" required><input value={firstName} onChange={(event) => setFirstName(event.target.value)} autoComplete="given-name" placeholder="Votre prénom" required /></Field>
                  <Field label="Nom" required><input value={lastName} onChange={(event) => setLastName(event.target.value)} autoComplete="family-name" placeholder="Votre nom" required /></Field>
                  <Field label="Téléphone" required><input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} autoComplete="tel" inputMode="tel" placeholder="06 12 34 56 78" required /></Field>
                  {!session && <Field label="E-mail" hint="confirmation et suivi" required><input type="email" value={guestEmail} onChange={(event) => setGuestEmail(event.target.value)} autoComplete="email" inputMode="email" placeholder="vous@exemple.fr" required /></Field>}
                </div>
                {!contactValid && (firstName || lastName || phone || guestEmail) && <InlineAlert>Vérifiez les informations obligatoires avant de continuer.</InlineAlert>}
              </StepCard>
            )}

            {currentStep.slug === 'livraison' && (
              <StepCard icon={selectedMode === 'delivery' ? '📍' : '🏪'} eyebrow="Étape 3 sur 6">
                {selectedMode === 'delivery' ? (
                  <>
                    <Field label="Adresse complète" hint="numéro, rue, code postal et ville" required>
                      <input value={address} onChange={(event) => setAddress(event.target.value)} autoComplete="street-address" placeholder="12 rue du Port, 56000 Vannes" required />
                    </Field>
                    {savedAddresses.length > 0 && (
                      <div className="checkout-flow-saved-addresses" aria-label="Adresses enregistrées">
                        <span>Adresses enregistrées</span>
                        {savedAddresses.map((saved) => (
                          <button type="button" key={saved.id} className={address === saved.address ? 'is-active' : ''} onClick={() => { setAddress(saved.address); if (saved.instructions) setCourierNote(saved.instructions); }}>
                            <i>📍</i><strong>{saved.address}</strong>{address === saved.address && <b>✓</b>}
                          </button>
                        ))}
                      </div>
                    )}
                    {driverCapacity.loading && <Availability tone="loading">Vérification des livreurs disponibles…</Availability>}
                    {noDriver && <Availability tone="error">Aucun livreur n’est disponible maintenant. Revenez à la planification pour choisir un autre horaire.</Availability>}
                    {!driverCapacity.loading && !noDriver && <Availability tone="success">{scheduleMode === 'later' ? 'La disponibilité sera confirmée pour le créneau choisi.' : 'Un livreur est disponible pour votre commande.'}</Availability>}
                  </>
                ) : (
                  <div className="checkout-flow-pickup-card">
                    <span>🏪</span>
                    <div><small>Retrait chez</small><strong>{restaurant.name}</strong><p>{restaurant.address || 'L’adresse du restaurant sera indiquée dans la confirmation.'}</p></div>
                  </div>
                )}
              </StepCard>
            )}

            {currentStep.slug === 'instructions' && (
              <StepCard icon="✍️" eyebrow="Étape 4 sur 6">
                <div className={`checkout-flow-notes${selectedMode === 'delivery' ? ' checkout-flow-notes--two' : ''}`}>
                  <CounterTextarea
                    label="Note pour le restaurant"
                    badge="Cuisine"
                    value={restaurantNote}
                    setValue={setRestaurantNote}
                    placeholder="Ex. : sauce à part, sans couverts, cuisson souhaitée…"
                  />
                  {selectedMode === 'delivery' && (
                    <CounterTextarea
                      label="Instructions pour le livreur"
                      badge="Livraison"
                      value={courierNote}
                      setValue={setCourierNote}
                      placeholder="Ex. : bâtiment B, 3e étage, code 4582, appeler en arrivant…"
                    />
                  )}
                </div>
                <p className="checkout-flow-privacy">🔐 Chaque message est visible uniquement par son destinataire.</p>
                {selectedMode === 'delivery' && (
                  <div className="checkout-flow-tip">
                    <div><h2>Pourboire au livreur</h2><p>Facultatif. Le montant est intégralement ajouté à la commande.</p></div>
                    <div>
                      {TIP_PRESETS.map((value) => (
                        <button type="button" key={value} className={tip === value ? 'is-active' : ''} onClick={() => setTip(value)}>{value === 0 ? 'Aucun' : euro(value)}</button>
                      ))}
                    </div>
                  </div>
                )}
              </StepCard>
            )}

            {currentStep.slug === 'recapitulatif' && (
              <StepCard icon="✓" eyebrow="Étape 5 sur 6">
                <div className="checkout-flow-recap-mobile-full">{miniSummary}</div>
                <div className="checkout-flow-promo">
                  <div><h2>Vous avez un code promo ?</h2><p>Ajoutez-le avant d’accéder au paiement.</p></div>
                  {appliedPromo ? (
                    <div className="checkout-flow-promo-success"><span>✓ {appliedPromo.code} appliqué</span><button type="button" onClick={() => { setAppliedPromo(null); setPromoInput(''); }}>Retirer</button></div>
                  ) : (
                    <div className="checkout-flow-promo-form"><input value={promoInput} onChange={(event) => { setPromoInput(event.target.value.toUpperCase()); setPromoError(''); }} placeholder="CODE PROMO" aria-label="Code promo" /><button type="button" onClick={applyPromo} disabled={promoChecking || !promoInput.trim()}>{promoChecking ? '…' : 'Appliquer'}</button></div>
                  )}
                  {promoError && <small className="checkout-flow-promo-error">{promoError}</small>}
                </div>
                <OrderDetailsSummary mode={selectedMode} scheduleMode={scheduleMode} scheduledFor={scheduledFor} address={address} restaurantNote={restaurantNote} courierNote={courierNote} />
                <label className="checkout-flow-consent">
                  <input type="checkbox" checked={termsAccepted} onChange={(event) => setTermsAccepted(event.target.checked)} />
                  <span>J’ai vérifié ma commande et j’accepte les <a href="#/cgu" target="_blank" rel="noreferrer">conditions générales</a> et la <a href="/privacy" target="_blank" rel="noreferrer">politique de confidentialité</a>. Je comprends que la validation entraîne une obligation de paiement.</span>
                </label>
                {belowMin && <InlineAlert>Minimum de commande : {euro(minOrder)}. Il manque {euro(minOrder - subtotal)}.</InlineAlert>}
              </StepCard>
            )}

            {currentStep.slug === 'paiement' && (
              <StepCard icon="💳" eyebrow="Étape 6 sur 6">
                {!canOrder ? (
                  <div className="checkout-flow-payment-blocked">
                    <span>!</span><div><h2>Une étape doit être complétée</h2><p>Revenez à la première information manquante avant de payer.</p></div>
                    <button type="button" className="primary" onClick={() => navigate(stepPath(firstBlockingStep({ planValid, contactValid, deliveryValid, recapValid })))}>Corriger</button>
                  </div>
                ) : (
                  <>
                    <div className="checkout-flow-secure-heading"><span>🔒</span><div><h2>Paiement sécurisé</h2><p>Vos informations bancaires sont traitées directement par Stripe.</p></div><strong>{euro(total)}</strong></div>
                    {payCfg.enabled ? (
                      <StripeCardForm
                        publishableKey={payCfg.publishableKey}
                        restaurantId={restaurant.id}
                        items={cart.items}
                        mode={selectedMode}
                        promoCode={appliedPromo?.code || null}
                        tip={tipValue}
                        address={selectedMode === 'delivery' ? address : ''}
                        scheduledFor={scheduledFor ? scheduledFor.toISOString() : null}
                        expectedAmount={total}
                        amountLabel={euro(Math.max(0, total))}
                        disabled={!canOrder || submitting}
                        onPaid={(paymentIntentId, checkoutToken) => placeOrder('card_online', paymentIntentId, checkoutToken)}
                      />
                    ) : (
                      <>
                        <p className="checkout-payment-unavailable">{demoAllowed ? 'Mode développement : la commande sera créée comme non payée.' : 'Paiement temporairement indisponible.'}</p>
                        <button type="button" className={`primary wide checkout-submit${submitting ? ' loading' : ''}`} disabled={!demoAllowed || submitting} onClick={() => placeOrder('card_online')}>
                          {submitting ? 'Envoi…' : `Commander et payer · ${euro(total)}`}
                        </button>
                      </>
                    )}
                  </>
                )}
              </StepCard>
            )}

            {currentStep.slug !== 'paiement' && (
              <div className="checkout-flow-actions">
                <button type="button" className="ghost" onClick={goBack}>Retour</button>
                <button type="button" className="primary" onClick={continueFlow}>
                  {currentStep.slug === 'recapitulatif' ? `Passer au paiement · ${euro(total)}` : 'Continuer'} <span>→</span>
                </button>
              </div>
            )}
          </section>

          <aside className="checkout-flow-sidebar">{miniSummary}</aside>
        </div>
      </main>
    </div>
  );
}

function CheckoutProgress({ currentIndex, onStep }) {
  return (
    <div className="checkout-flow-progress-wrap">
      <div className="checkout-flow-progress-mobile"><span>Étape {currentIndex + 1} sur {CHECKOUT_STEPS.length}</span><b>{CHECKOUT_STEPS[currentIndex].label}</b></div>
      <ol className="checkout-flow-progress" style={{ '--checkout-progress': currentIndex + 1 }} aria-label="Progression de la commande">
        {CHECKOUT_STEPS.map((step, index) => (
          <li key={step.slug} className={`${index < currentIndex ? 'is-done' : ''}${index === currentIndex ? ' is-active' : ''}`}>
            <button type="button" disabled={index > currentIndex} onClick={() => onStep(index)} aria-current={index === currentIndex ? 'step' : undefined}>
              <b>{index < currentIndex ? '✓' : index + 1}</b><span>{step.compact}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

function StepCard({ icon, eyebrow, children }) {
  return (
    <article className="checkout-flow-card">
      <div className="checkout-flow-card__top"><span>{icon}</span><p>{eyebrow}</p></div>
      {children}
    </article>
  );
}

function ChoiceCard({ active, icon, title, text, onClick }) {
  return (
    <button type="button" className={`checkout-flow-choice${active ? ' is-active' : ''}`} onClick={onClick}>
      <span>{icon}</span><div><strong>{title}</strong><small>{text}</small></div><b>{active ? '✓' : ''}</b>
    </button>
  );
}

function CounterTextarea({ label, badge, value, setValue, placeholder }) {
  return (
    <label className="checkout-flow-note-field">
      <span><strong>{label}</strong><i>{badge}</i></span>
      <textarea value={value} onChange={(event) => setValue(event.target.value.slice(0, NOTE_MAX))} maxLength={NOTE_MAX} placeholder={placeholder} rows={5} />
      <small>{value.length}/{NOTE_MAX}</small>
    </label>
  );
}

function Availability({ tone, children }) {
  return <p className={`checkout-flow-availability is-${tone}`}><span>{tone === 'success' ? '✓' : tone === 'error' ? '!' : '…'}</span>{children}</p>;
}

function InlineAlert({ children }) {
  return <p className="checkout-flow-alert" role="status"><span>!</span>{children}</p>;
}

function PriceLine({ label, value, total = false, discount = false }) {
  return <p className={`${total ? 'is-total' : ''}${discount ? ' is-discount' : ''}`}><span>{label}</span><strong>{value}</strong></p>;
}

function OrderSummary({ restaurant, restaurantLogo, cart, subtotal, delivery, serviceFee, tipValue, promoDiscount, appliedPromo, total, mode, compact }) {
  return (
    <section className={`checkout-flow-summary${compact ? ' is-compact' : ''}`} aria-label="Récapitulatif de la commande">
      <div className="checkout-flow-summary__restaurant">
        {restaurantLogo ? <img src={restaurantLogo} alt="" /> : <span>{initials(restaurant.name)}</span>}
        <div><small>Commande chez</small><strong>{restaurant.name}</strong><button type="button" onClick={() => navigate(`/restaurants/${restaurant.slug}`)}>Modifier le panier</button></div>
      </div>
      <div className="checkout-flow-summary__items">
        {cart.items.map((item) => (
          <div className="checkout-flow-summary__item" key={item.lineId}>
            <div><p><strong>{item.qty}×</strong><span>{item.name}</span></p><CartOptions item={item} /></div>
            <b>{euro(item.price * item.qty)}</b>
          </div>
        ))}
      </div>
      <div className="checkout-flow-summary__prices">
        <PriceLine label="Sous-total" value={euro(subtotal)} />
        {mode === 'delivery' && <PriceLine label="Livraison" value={euro(delivery)} />}
        {serviceFee > 0 && <PriceLine label="Frais de service" value={euro(serviceFee)} />}
        {tipValue > 0 && <PriceLine label="Pourboire" value={euro(tipValue)} />}
        {promoDiscount > 0 && <PriceLine label={`Réduction · ${appliedPromo?.code}`} value={`−${euro(promoDiscount)}`} discount />}
        <PriceLine label="Total" value={euro(Math.max(0, total))} total />
      </div>
      <div className="checkout-flow-summary__secure"><span>🔒</span><p><strong>Paiement sécurisé</strong><small>Protection Stripe</small></p></div>
    </section>
  );
}

function OrderDetailsSummary({ mode, scheduleMode, scheduledFor, address, restaurantNote, courierNote }) {
  return (
    <div className="checkout-flow-order-details">
      <div><span>🕒</span><p><small>Horaire</small><strong>{scheduleMode === 'asap' ? 'Au plus vite' : formatScheduledDate(scheduledFor)}</strong></p></div>
      <div><span>{mode === 'delivery' ? '📍' : '🏪'}</span><p><small>{mode === 'delivery' ? 'Livraison' : 'Retrait'}</small><strong>{mode === 'delivery' ? address : 'Au restaurant'}</strong></p></div>
      <div><span>✍️</span><p><small>Instructions</small><strong>{restaurantNote || courierNote ? 'Ajoutées à la commande' : 'Aucune instruction'}</strong></p></div>
    </div>
  );
}

function splitCustomerName(value) {
  const parts = String(value || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return { firstName: '', lastName: '' };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

function stepTitle(slug, mode) {
  const titles = {
    planification: 'Choisissez votre horaire',
    identification: 'Comment pouvons-nous vous contacter ?',
    livraison: mode === 'delivery' ? 'Où devons-nous livrer ?' : 'Retrait de votre commande',
    instructions: 'Ajoutez vos préférences',
    recapitulatif: 'Vérifiez votre commande',
    paiement: 'Finalisez le paiement',
  };
  return titles[slug] || titles.planification;
}

function stepSubtitle(slug, mode) {
  const subtitles = {
    planification: 'Décidez dès maintenant entre une commande rapide ou programmée.',
    identification: 'Connectez-vous ou commandez simplement en tant qu’invité.',
    livraison: mode === 'delivery' ? 'Une adresse précise permet au livreur de vous trouver rapidement.' : 'Votre commande sera préparée pour un retrait sur place.',
    instructions: 'La cuisine et le livreur reçoivent chacun le bon message.',
    recapitulatif: 'Contrôlez les articles, l’horaire et le montant avant de payer.',
    paiement: 'Une dernière étape, sécurisée par Stripe.',
  };
  return subtitles[slug] || subtitles.planification;
}

function firstBlockingStep({ planValid, contactValid, deliveryValid, recapValid }) {
  if (!planValid) return 0;
  if (!contactValid) return 1;
  if (!deliveryValid) return 2;
  if (!recapValid) return 4;
  return 5;
}

function localDateTimeMin() {
  const date = new Date(Date.now() + 5 * 60 * 1000);
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatScheduledDate(date) {
  if (!date || Number.isNaN(date.getTime())) return 'À définir';
  return new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(date);
}
