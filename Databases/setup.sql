-- =========================================================================
-- ExpenseTracker_DB Setup Script (Multi-User + JWT Ready)
-- =========================================================================

IF DB_ID(N'ExpenseTracker_DB') IS NULL
BEGIN
    CREATE DATABASE [ExpenseTracker_DB];
END
GO

USE [ExpenseTracker_DB];
GO

-- 1. ตารางผู้ใช้งาน (T_User)
IF OBJECT_ID(N'dbo.T_User', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.T_User (
        UserID       INT IDENTITY(1,1) PRIMARY KEY,
        Username     NVARCHAR(100) NOT NULL UNIQUE,
        PasswordHash NVARCHAR(500) NOT NULL,
        CreatedAt    DATETIME NOT NULL DEFAULT GETDATE()
    );
END
GO

-- 2. ตารางหมวดหมู่ (T_Category)
IF OBJECT_ID(N'dbo.T_Category', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.T_Category (
        CategoryID   INT IDENTITY(1,1) PRIMARY KEY,
        CategoryName NVARCHAR(100) NOT NULL,
        TransType    VARCHAR(10) NOT NULL
    );

    SET IDENTITY_INSERT dbo.T_Category ON;
    INSERT INTO dbo.T_Category (CategoryID, CategoryName, TransType) VALUES
        (1, N'เงินเดือน / เบี้ยเลี้ยง', 'INCOME'),
        (2, N'ค่าอาหารและเครื่องดื่ม', 'EXPENSE'),
        (3, N'ค่าเดินทาง / BTS', 'EXPENSE'),
        (4, N'ค่าอุปกรณ์เกม / ไอที', 'EXPENSE'),
        (5, N'รายได้พิเศษ / ฟรีแลนซ์', 'INCOME'),
        (6, N'ค่าช้อปปิ้ง / ของใช้ส่วนตัว', 'EXPENSE');
    SET IDENTITY_INSERT dbo.T_Category OFF;
END
GO

-- 3. ตารางบันทึกรายรับ-รายจ่าย (T_Transaction) พร้อม UserID
IF OBJECT_ID(N'dbo.T_Transaction', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.T_Transaction (
        TransID       INT IDENTITY(1,1) PRIMARY KEY,
        UserID        INT NOT NULL,
        TransDate     DATE NOT NULL,
        CategoryID    INT NOT NULL,
        Description   NVARCHAR(255) NULL,
        Amount        DECIMAL(10, 2) NOT NULL,
        CreatedDate   DATETIME NOT NULL DEFAULT GETDATE(),
        PaymentMethod NVARCHAR(50) NOT NULL DEFAULT N'เงินสด',
        ImageUrl      NVARCHAR(500) NULL,
        SlipUrl       NVARCHAR(500) NULL,
        CONSTRAINT FK_Transaction_Category FOREIGN KEY (CategoryID) REFERENCES dbo.T_Category(CategoryID),
        CONSTRAINT FK_Transaction_User FOREIGN KEY (UserID) REFERENCES dbo.T_User(UserID)
    );
END
ELSE
BEGIN
    IF COL_LENGTH('dbo.T_Transaction', 'UserID') IS NULL
    BEGIN
        ALTER TABLE dbo.T_Transaction ADD UserID INT NULL;
        IF OBJECT_ID(N'dbo.FK_Transaction_User', N'F') IS NULL
        BEGIN
            ALTER TABLE dbo.T_Transaction WITH NOCHECK
            ADD CONSTRAINT FK_Transaction_User FOREIGN KEY (UserID) REFERENCES dbo.T_User(UserID);
        END
    END

    IF COL_LENGTH('dbo.T_Transaction', 'ImageUrl') IS NULL
    BEGIN
        ALTER TABLE dbo.T_Transaction ADD ImageUrl NVARCHAR(500) NULL;
    END

    IF COL_LENGTH('dbo.T_Transaction', 'SlipUrl') IS NULL
    BEGIN
        ALTER TABLE dbo.T_Transaction ADD SlipUrl NVARCHAR(500) NULL;
    END

    -- แปลงคอลัมน์เป็น NVARCHAR เพื่อรองรับภาษาไทย (Unicode) โดยไม่ทำให้ข้อมูลเก่าหาย
    ALTER TABLE dbo.T_Transaction ALTER COLUMN Description NVARCHAR(255) NULL;
    ALTER TABLE dbo.T_Transaction ALTER COLUMN PaymentMethod NVARCHAR(50) NULL;
END
GO

-- 4. ตารางตั้งงบประมาณรายเดือนแยกตามหมวดหมู่ (T_Budget)
IF OBJECT_ID(N'dbo.T_Budget', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.T_Budget (
        BudgetId     INT IDENTITY(1,1) PRIMARY KEY,
        UserId       INT NOT NULL,
        CategoryId   INT NOT NULL,
        MonthlyLimit DECIMAL(12, 2) NOT NULL,
        UpdatedAt    DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT UQ_Budget_User_Category UNIQUE (UserId, CategoryId),
        CONSTRAINT FK_Budget_User FOREIGN KEY (UserId) REFERENCES dbo.T_User(UserID),
        CONSTRAINT FK_Budget_Category FOREIGN KEY (CategoryId) REFERENCES dbo.T_Category(CategoryID)
    );
END
GO

-- 5. ตารางเชื่อมบัญชีคู่รัก (T_CoupleLink)
IF OBJECT_ID(N'dbo.T_CoupleLink', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.T_CoupleLink (
        CoupleID   INT IDENTITY(1,1) PRIMARY KEY,
        User1ID    INT NOT NULL,
        User2ID    INT NULL,
        InviteCode NVARCHAR(10) NOT NULL,
        CreatedAt  DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT UQ_CoupleLink_InviteCode UNIQUE (InviteCode),
        CONSTRAINT FK_CoupleLink_User1 FOREIGN KEY (User1ID) REFERENCES dbo.T_User(UserID),
        CONSTRAINT FK_CoupleLink_User2 FOREIGN KEY (User2ID) REFERENCES dbo.T_User(UserID)
    );
END
GO

-- 6. ตารางจดยอดค้างหารคู่รัก (T_CoupleIOU)
IF OBJECT_ID(N'dbo.T_CoupleIOU', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.T_CoupleIOU (
        IouID        INT IDENTITY(1,1) PRIMARY KEY,
        CoupleID     INT NOT NULL,
        PaidByUserID INT NOT NULL,
        Description  NVARCHAR(255) NOT NULL,
        TotalAmount  DECIMAL(12, 2) NOT NULL,
        SplitAmount  DECIMAL(12, 2) NOT NULL,
        IouDate      DATE NOT NULL,
        IsSettled    BIT NOT NULL DEFAULT 0,
        CreatedAt    DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT FK_CoupleIOU_Couple FOREIGN KEY (CoupleID) REFERENCES dbo.T_CoupleLink(CoupleID),
        CONSTRAINT FK_CoupleIOU_PaidBy FOREIGN KEY (PaidByUserID) REFERENCES dbo.T_User(UserID)
    );
END
GO

-- 7. ตารางกระปุกออมเงินร่วมกัน (T_SavingsGoal)
IF OBJECT_ID(N'dbo.T_SavingsGoal', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.T_SavingsGoal (
        GoalID        INT IDENTITY(1,1) PRIMARY KEY,
        CoupleID      INT NULL,
        UserID        INT NOT NULL,
        GoalName      NVARCHAR(150) NOT NULL,
        TargetAmount  DECIMAL(12, 2) NOT NULL,
        CurrentAmount DECIMAL(12, 2) NOT NULL DEFAULT 0,
        IconName      NVARCHAR(50) NOT NULL DEFAULT N'piggy-bank',
        CreatedAt     DATETIME NOT NULL DEFAULT GETDATE(),
        CONSTRAINT FK_SavingsGoal_Couple FOREIGN KEY (CoupleID) REFERENCES dbo.T_CoupleLink(CoupleID),
        CONSTRAINT FK_SavingsGoal_User FOREIGN KEY (UserID) REFERENCES dbo.T_User(UserID)
    );
END
GO

-- =========================================================================
-- Stored Procedures (แยกข้อมูลตาม @UserID ของผู้ที่ล็อกอินอยู่เท่านั้น)
-- =========================================================================

-- 1. ดึงรายการตาม UserID และตัวกรอง
CREATE OR ALTER PROCEDURE dbo.sp_GetTransactions
    @UserID        INT,
    @CategoryID    INT = NULL,
    @Search        NVARCHAR(100) = NULL,
    @PaymentMethod NVARCHAR(50) = NULL,
    @StartDate     DATE = NULL,
    @EndDate       DATE = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        t.TransID,
        t.TransDate,
        c.TransType,
        c.CategoryName,
        t.Description,
        t.Amount,
        t.CategoryID,
        t.PaymentMethod,
        t.ImageUrl,
        t.SlipUrl
    FROM dbo.T_Transaction AS t
    INNER JOIN dbo.T_Category AS c ON t.CategoryID = c.CategoryID
    WHERE t.UserID = @UserID
      AND (@CategoryID IS NULL OR t.CategoryID = @CategoryID)
      AND (NULLIF(LTRIM(RTRIM(@Search)), N'') IS NULL OR t.Description LIKE N'%' + LTRIM(RTRIM(@Search)) + N'%')
      AND (NULLIF(LTRIM(RTRIM(@PaymentMethod)), N'') IS NULL OR t.PaymentMethod = LTRIM(RTRIM(@PaymentMethod)))
      AND (@StartDate IS NULL OR t.TransDate >= @StartDate)
      AND (@EndDate IS NULL OR t.TransDate <= @EndDate)
    ORDER BY t.TransDate DESC, t.TransID DESC;
END;
GO

-- 2. เพิ่มรายการใหม่โดยผูกกับ @UserID
CREATE OR ALTER PROCEDURE dbo.sp_AddTransaction
    @UserID        INT,
    @TransDate     DATE,
    @CategoryID    INT,
    @Description   NVARCHAR(255) = NULL,
    @Amount        DECIMAL(10, 2),
    @PaymentMethod NVARCHAR(50) = N'เงินสด',
    @ImageUrl      NVARCHAR(500) = NULL,
    @SlipUrl       NVARCHAR(500) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO dbo.T_Transaction (UserID, TransDate, CategoryID, Description, Amount, PaymentMethod, ImageUrl, SlipUrl)
    VALUES (@UserID, @TransDate, @CategoryID, @Description, @Amount, @PaymentMethod, @ImageUrl, @SlipUrl);
END;
GO

-- 3. แก้ไขรายการเดิม (ต้องตรงทั้ง TransID และ UserID)
CREATE OR ALTER PROCEDURE dbo.sp_UpdateTransaction
    @TransID       INT,
    @UserID        INT,
    @TransDate     DATE,
    @CategoryID    INT,
    @Description   NVARCHAR(255) = NULL,
    @Amount        DECIMAL(10, 2),
    @PaymentMethod NVARCHAR(50) = N'เงินสด',
    @ImageUrl      NVARCHAR(500) = NULL,
    @SlipUrl       NVARCHAR(500) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    UPDATE dbo.T_Transaction
    SET
        TransDate     = @TransDate,
        CategoryID    = @CategoryID,
        Description   = @Description,
        Amount        = @Amount,
        PaymentMethod = @PaymentMethod,
        ImageUrl      = @ImageUrl,
        SlipUrl       = @SlipUrl
    WHERE TransID = @TransID AND UserID = @UserID;
END;
GO

-- 4. ลบรายการ (ต้องตรงทั้ง TransID และ UserID)
CREATE OR ALTER PROCEDURE dbo.sp_DeleteTransaction
    @TransID INT,
    @UserID  INT
AS
BEGIN
    SET NOCOUNT ON;

    DELETE FROM dbo.T_Transaction
    WHERE TransID = @TransID AND UserID = @UserID;
END;
GO

-- 5. ดึงยอดสรุปรายรับ-รายจ่าย-คงเหลือ เฉพาะของ @UserID
CREATE OR ALTER PROCEDURE dbo.sp_GetSummary
    @UserID INT
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        ISNULL(SUM(CASE WHEN c.TransType = 'INCOME' THEN t.Amount ELSE 0 END), 0) AS TotalIncome,
        ISNULL(SUM(CASE WHEN c.TransType = 'EXPENSE' THEN t.Amount ELSE 0 END), 0) AS TotalExpense,
        ISNULL(SUM(CASE WHEN c.TransType = 'INCOME' THEN t.Amount ELSE -t.Amount END), 0) AS NetBalance
    FROM dbo.T_Transaction AS t
    INNER JOIN dbo.T_Category AS c ON t.CategoryID = c.CategoryID
    WHERE t.UserID = @UserID;
END;
GO
