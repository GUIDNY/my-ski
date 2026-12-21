/*
 * Can a card be charged in euro? Since 21.12.2026 no: the acquirer never approved EUR on the
 * company's PayPlus terminal, so every euro payment was refused (PayPlus error 301).
 * While this is false every card payment is charged in shekels at the site's rate (lib/fx.ts),
 * and the payment screens say so. Once PayPlus approves EUR: change it to true, that's all.
 */
export const EUR_CARDS: boolean = false;

export const ils = (n: number) => `₪${Math.round(n).toLocaleString("en-US")}`;
