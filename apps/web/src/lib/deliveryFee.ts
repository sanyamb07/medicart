// The delivery fee the server will charge (shipping.Service.DeliveryFee):
// free once the item subtotal reaches the threshold.
export function deliveryFeeFor(area: { deliveryFeePaise: number; freeAbovePaise?: number }, subtotalPaise: number): number {
  return area.freeAbovePaise != null && subtotalPaise >= area.freeAbovePaise ? 0 : area.deliveryFeePaise;
}
