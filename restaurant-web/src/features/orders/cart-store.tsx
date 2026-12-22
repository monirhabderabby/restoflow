'use client';

import { useEffect, useReducer, type Dispatch } from 'react';
import { EMPTY_CART, cartReducer, parseStoredCart, type CartAction, type CartState } from './cart';

const storageKey = (branchId: string) => `rf_cart_${branchId}`;

function readStored(branchId: string): CartState {
  if (typeof window === 'undefined') return EMPTY_CART;
  return parseStoredCart(window.sessionStorage.getItem(storageKey(branchId)));
}

/** Cart in a reducer, saved to sessionStorage per branch so a refresh keeps the sale in progress. */
export function useCart(branchId: string): [CartState, Dispatch<CartAction>] {
  const [state, dispatch] = useReducer(cartReducer, branchId, readStored);
  useEffect(() => {
    const key = storageKey(branchId);
    if (state.lines.length === 0 && state.phone === '') window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, JSON.stringify(state));
  }, [branchId, state]);
  return [state, dispatch];
}
