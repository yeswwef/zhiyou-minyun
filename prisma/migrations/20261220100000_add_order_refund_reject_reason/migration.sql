-- 订单退款：记录商户驳回退款的原因。

ALTER TABLE `Order`
  ADD COLUMN `refundRejectReason` TEXT NULL;
