-- 修复演示账号的角色与昵称（可重复执行）
-- 用法：mysql -u zhiyou -p zhiyou < deploy/database/fix-demo-accounts.sql

UPDATE `user`
SET `nickname` = '平台管理员',
    `role` = 'ADMIN',
    `disabledAt` = NULL
WHERE `username` = 'demo_admin';

UPDATE `user`
SET `nickname` = '景点管理员',
    `role` = 'TICKET_ADMIN',
    `disabledAt` = NULL
WHERE `username` = 'demo_ticket';

SELECT `username`, `nickname`, `role`,
       CASE WHEN `disabledAt` IS NULL THEN '正常' ELSE '已注销' END AS `status`
FROM `user`
WHERE `username` IN ('demo_admin', 'demo_ticket');
