import React from 'react'
import '../styles/feedback.css'

export function awaitingPayment(order) {
  return !!order && order.payment_status === 'pending' &&
    (!order.payment_review_status || order.payment_review_status === 'not_submitted')
}

export default function OrderProgress({order,issue}) {
  if (!order) return null
  const review = order.payment_review_status
  const stopped = order.payment_status === 'cancelled' ? '订单已取消' :
    order.license?.status === 'revoked' ? '授权已撤销' :
    review === 'rejected' ? '审核未通过，请查看原因' : ''
  const paid = order.payment_status === 'paid'
  const delivered = paid && review === 'approved' && order.delivery_status === 'delivered'
  const managed = paid && review === 'approved' && order.delivery_status === 'merchant_managed'
  const step = stopped ? -1 : delivered ? 3 : paid ? 2 : review === 'pending' ? 1 : 0
  const status = stopped || (managed ? '付款已核实，由商家交付' : ['已创建订单，请核对付款信息','凭证审核中，请勿重复付款','付款已核实，等待交付','已完成交付'][step])
  return <div className="arx-flow" role="status" aria-atomic="true" data-stopped={!!stopped}>
    <strong key={status}>{status}</strong>
    {issue && <p style={{margin:"6px 0",fontSize:13}}>{issue}</p>}
    {!stopped && <div className="arx-stages" aria-hidden="true">
      {['创建','审核','已核款','交付'].map((label,i)=><span key={label} data-on={i<=step} data-current={i===step}>{label}</span>)}
    </div>}
  </div>
}
