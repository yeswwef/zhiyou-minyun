-- 应急工单处置记录：处理说明与处置人。

ALTER TABLE `EmergencyRequest`
  ADD COLUMN `handleNote` TEXT NULL,
  ADD COLUMN `handledByName` VARCHAR(191) NULL;
