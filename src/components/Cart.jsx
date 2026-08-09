import { useEffect, useMemo, useState } from 'react';
import { euro } from '../services/format.js';
import { navigate } from '../services/router.js';
import Icon from './Icon.jsx';

export function cartSubtotal(cart) {
  return cart.items.reduce((sum, item) => sum + item.price * item.qty, 0);
}

export default function Cart({ cart, restaurant, mode, serviceFee = 0, updateQty, clearCart }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pulse, setPulse] = useState(false);
  const subtotal = cartSubtotal(cart);
  const delivery = mode === 'delivery' && subtotal > 0 ? Number(restaurant?.deliveryFee || 0) : 0;
  const fee = Math.max(0, Number(serviceFee || 0));
  const total = subtotal + delivery + fee;
  const itemCount = cart.items.reduce((count, item) => count + item.qty, 0);
  const minOrder = Number(restaurant?.minOrder || 0);
  const missing = Math.max(0, minOrder - subtotal);
  const minProgress = minOrder > 0 ? Math.min(100, (subtotal / minOrder) * 100) : 100;
  const canOrder = itemCount > 0 && missing <= 0;

  useEffect(() => {
    if (!itemCount) return undefined;
    setPulse(true);
    const timer = window.setTimeout(() => setPulse(false), 480);
    return () => window.clearTimeout(timer);
  }, [itemCount]);

  const itemLabel = useMemo(() => `${itemCount} article${itemCount > 1 ? 's' : ''}`, [itemCount]);

  function checkout() {
    if (!canOrder) return;
    setDrawerOpen(false);
    navigate('/checkout');
  }

  const cartContent = (
    <>
      {!cart.items.length ? (
        <div className="cart-empty">
          <span className="cart-empty__icon"><Icon name="bag" size={30} /></span>
          <strong>Votre panier est vide</strong>
          <p>Ajoutez un plat pour commencer votre commande.</p>
        </div>
      ) : (
        <>
          <div className="cart-summary-heading">
            <div><strong>{itemLabel}</strong><span>chez {restaurant?.name || cart.restaurantName || 'ce restaurant'}</span></div>
          </div>
          <div className="cart-lines">
            {cart.items.map((item) => (
              <div className="cart-line cart-line--premium" key={item.lineId}>
                <div className="cart-line__content">
                  <strong>{item.name}</strong>
                  <small>{euro(item.price)} l’unité</small>
                  <CartOptions item={item} />
                </div>
                <div className="qty qty--premium" aria-label={`Quantité de ${item.name}`}>
                  <button onClick={() => updateQty(item.lineId, item.qty - 1)} aria-label={`Retirer un ${item.name}`}><Icon name="minus" size={15} /></button>
                  <span>{item.qty}</span>
                  <button onClick={() => updateQty(item.lineId, item.qty + 1)} aria-label={`Ajouter un ${item.name}`}><Icon name="plus" size={15} /></button>
                </div>
                <strong className="cart-line__total">{euro(item.price * item.qty)}</strong>
              </div>
            ))}
          </div>

          {minOrder > 0 && (
            <div className={`cart-minimum${missing <= 0 ? ' is-complete' : ''}`}>
              <div>
                <span>{missing > 0 ? `Encore ${euro(missing)} pour commander` : 'Commande minimum atteinte'}</span>
                {missing <= 0 && <Icon name="check" size={16} />}
              </div>
              <div className="cart-minimum__track"><span style={{ width: `${minProgress}%` }} /></div>
            </div>
          )}

          <div className="totals totals--premium">
            <p><span>Sous-total</span><strong>{euro(subtotal)}</strong></p>
            {mode === 'delivery' && <p><span>Livraison</span><strong>{delivery > 0 ? euro(delivery) : 'Offerte'}</strong></p>}
            {fee > 0 && <p><span>Frais de service</span><strong>{euro(fee)}</strong></p>}
            <p className="total"><span>Total estimé</span><strong>{euro(total)}</strong></p>
            <small>Le total final sera confirmé avant le paiement.</small>
          </div>

          <button className="primary wide cart-checkout-button" onClick={checkout} disabled={!canOrder}>
            <span>Commander</span><strong>{euro(total)}</strong><Icon name="arrow" size={18} />
          </button>
          <button className="link cart-clear" onClick={clearCart}>Vider le panier</button>
        </>
      )}
    </>
  );

  return (
    <>
      <aside className="cart-box cart-box--desktop cart-box--premium">
        <div className="cart-box__title"><Icon name="bag" size={21} /><h2>Votre commande</h2></div>
        {cartContent}
      </aside>

      {itemCount > 0 && (
        <button
          className={`cart-sticky-btn cart-sticky-btn--premium${pulse ? ' is-pulsing' : ''}`}
          onClick={() => setDrawerOpen(true)}
          aria-label={`Commander, ${itemLabel}, ${euro(total)}`}
        >
          <span className="cart-sticky-btn__count">{itemCount}</span>
          <span><strong>Commander</strong><small>{itemLabel}</small></span>
          <strong>{euro(total)}</strong>
          <Icon name="arrow" size={18} />
        </button>
      )}

      {drawerOpen && (
        <div className="cart-drawer-backdrop" onClick={() => setDrawerOpen(false)} role="dialog" aria-modal="true" aria-label="Panier">
          <div className="cart-drawer cart-drawer--premium" onClick={(event) => event.stopPropagation()}>
            <div className="cart-drawer__handle" />
            <div className="cart-drawer__header">
              <div><p className="eyebrow">Récapitulatif</p><h2>Votre commande</h2></div>
              <button className="cart-drawer__close" onClick={() => setDrawerOpen(false)} aria-label="Fermer le panier"><Icon name="close" size={20} /></button>
            </div>
            <div className="cart-drawer__body">{cartContent}</div>
          </div>
        </div>
      )}
    </>
  );
}

export function CartOptions({ item }) {
  const groups = item.selectedOptions || [];
  if (!groups.length) return null;
  return (
    <ul className="cart-options">
      {groups.map((group) => (
        <li key={group.groupId || group.groupName}>
          <span>{group.groupName}</span>
          <em>{group.choices.map((choice) => `${choice.name}${choice.price ? ` +${euro(choice.price)}` : ''}`).join(', ')}</em>
        </li>
      ))}
    </ul>
  );
}
