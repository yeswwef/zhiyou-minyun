-- 商户入驻审核状态；存量商户账号默认已通过，避免影响现有数据。

ALTER TABLE `User`
  ADD COLUMN `merchantStatus` VARCHAR(191) NULL,
  ADD COLUMN `merchantRejectReason` TEXT NULL;

UPDATE `User` SET `merchantStatus` = 'APPROVED' WHERE `role` = 'B';
