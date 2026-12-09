using System;
using System.Threading.Tasks;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;

namespace ExpenseTrackerAPI.Repositories
{
    public interface IUltimateSchemaInitializer
    {
        Task EnsureAllAsync();
    }

    public class UltimateSchemaInitializer : IUltimateSchemaInitializer
    {
        private readonly string _connectionString;
        private static bool _initialized = false;
        private static readonly object _initLock = new();

        public UltimateSchemaInitializer(IConfiguration configuration)
        {
            _connectionString = configuration.GetConnectionString("DefaultConnection")
                ?? throw new InvalidOperationException("Connection string 'DefaultConnection' not found.");
        }

        public async Task EnsureAllAsync()
        {
            if (_initialized) return;

            using var conn = new SqlConnection(_connectionString);
            await conn.OpenAsync();

            const string sql = @"
                IF OBJECT_ID('dbo.T_BillReminder', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_BillReminder (
                        BillId INT IDENTITY(1,1) PRIMARY KEY,
                        UserId INT NOT NULL,
                        Title NVARCHAR(150) NOT NULL,
                        Amount DECIMAL(18,2) NOT NULL,
                        CategoryId INT NOT NULL,
                        DueDate DATE NOT NULL,
                        Status NVARCHAR(20) NOT NULL CONSTRAINT DF_Bill_Status DEFAULT N'Pending',
                        SnoozedUntil DATE NULL,
                        LinkedRecurringId INT NULL,
                        LinkedSubscriptionId INT NULL,
                        Notes NVARCHAR(500) NULL,
                        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Bill_Created DEFAULT SYSUTCDATETIME(),
                        UpdatedAt DATETIME2 NOT NULL CONSTRAINT DF_Bill_Updated DEFAULT SYSUTCDATETIME()
                    );
                END;

                IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_T_BillReminder_User_Due' AND object_id = OBJECT_ID('dbo.T_BillReminder'))
                BEGIN
                    CREATE INDEX IX_T_BillReminder_User_Due ON dbo.T_BillReminder (UserId, Status, DueDate);
                END;

                IF OBJECT_ID('dbo.T_BillPayment', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_BillPayment (
                        PaymentId INT IDENTITY(1,1) PRIMARY KEY,
                        BillId INT NOT NULL,
                        UserId INT NOT NULL,
                        PaidAmount DECIMAL(18,2) NOT NULL,
                        PaidDate DATE NOT NULL,
                        LinkedTransId INT NULL,
                        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_BillPay_Created DEFAULT SYSUTCDATETIME()
                    );
                END;

                IF OBJECT_ID('dbo.T_DashboardLayout', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_DashboardLayout (
                        LayoutId INT IDENTITY(1,1) PRIMARY KEY,
                        UserId INT NOT NULL,
                        LayoutJson NVARCHAR(MAX) NOT NULL,
                        UpdatedAt DATETIME2 NOT NULL CONSTRAINT DF_DashLayout_Updated DEFAULT SYSUTCDATETIME(),
                        CONSTRAINT UQ_T_DashboardLayout_User UNIQUE (UserId)
                    );
                END;

                IF OBJECT_ID('dbo.T_AutomationRule', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_AutomationRule (
                        RuleId INT IDENTITY(1,1) PRIMARY KEY,
                        UserId INT NOT NULL,
                        Name NVARCHAR(150) NOT NULL,
                        Priority INT NOT NULL CONSTRAINT DF_AutoRule_Prio DEFAULT 10,
                        IsEnabled BIT NOT NULL CONSTRAINT DF_AutoRule_Enabled DEFAULT 1,
                        MatchField NVARCHAR(30) NOT NULL,
                        MatchOperator NVARCHAR(30) NOT NULL,
                        MatchValue NVARCHAR(200) NOT NULL,
                        TargetCategoryId INT NOT NULL,
                        TagsCsv NVARCHAR(250) NULL,
                        LabelText NVARCHAR(100) NULL,
                        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_AutoRule_Created DEFAULT SYSUTCDATETIME(),
                        UpdatedAt DATETIME2 NOT NULL CONSTRAINT DF_AutoRule_Updated DEFAULT SYSUTCDATETIME()
                    );
                END;

                IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_T_AutomationRule_User_Prio' AND object_id = OBJECT_ID('dbo.T_AutomationRule'))
                BEGIN
                    CREATE INDEX IX_T_AutomationRule_User_Prio ON dbo.T_AutomationRule (UserId, IsEnabled, Priority);
                END;

                IF OBJECT_ID('dbo.T_AutomationExecution', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_AutomationExecution (
                        ExecutionId INT IDENTITY(1,1) PRIMARY KEY,
                        RuleId INT NOT NULL,
                        UserId INT NOT NULL,
                        TransactionId INT NULL,
                        MatchedSummary NVARCHAR(300) NOT NULL,
                        WasConfirmed BIT NOT NULL CONSTRAINT DF_AutoExec_Conf DEFAULT 0,
                        ExecutedAt DATETIME2 NOT NULL CONSTRAINT DF_AutoExec_At DEFAULT SYSUTCDATETIME()
                    );
                END;

                IF OBJECT_ID('dbo.T_ReceiptDocument', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_ReceiptDocument (
                        ReceiptId INT IDENTITY(1,1) PRIMARY KEY,
                        UserId INT NOT NULL,
                        FileName NVARCHAR(200) NOT NULL,
                        StoredRelativePath NVARCHAR(300) NOT NULL,
                        ContentType NVARCHAR(80) NOT NULL,
                        FileSizeBytes BIGINT NOT NULL,
                        Merchant NVARCHAR(150) NULL,
                        PurchaseDate DATE NULL,
                        PurchaseAmount DECIMAL(18,2) NULL,
                        Description NVARCHAR(400) NULL,
                        LinkedTransId INT NULL,
                        OcrStatus NVARCHAR(30) NOT NULL CONSTRAINT DF_Receipt_Ocr DEFAULT N'None',
                        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Receipt_Created DEFAULT SYSUTCDATETIME()
                    );
                END;

                IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_T_ReceiptDocument_User_Created' AND object_id = OBJECT_ID('dbo.T_ReceiptDocument'))
                BEGIN
                    CREATE INDEX IX_T_ReceiptDocument_User_Created ON dbo.T_ReceiptDocument (UserId, CreatedAt DESC);
                END;

                IF OBJECT_ID('dbo.T_WarrantyRecord', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_WarrantyRecord (
                        WarrantyId INT IDENTITY(1,1) PRIMARY KEY,
                        UserId INT NOT NULL,
                        ReceiptId INT NULL,
                        ProductName NVARCHAR(150) NOT NULL,
                        Merchant NVARCHAR(150) NULL,
                        StartDate DATE NOT NULL,
                        ExpirationDate DATE NOT NULL,
                        ReminderDaysBefore INT NOT NULL CONSTRAINT DF_Warranty_Rem DEFAULT 30,
                        Notes NVARCHAR(400) NULL,
                        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Warranty_Created DEFAULT SYSUTCDATETIME()
                    );
                END;

                IF OBJECT_ID('dbo.T_NotificationPreference', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_NotificationPreference (
                        UserId INT PRIMARY KEY,
                        PrefsJson NVARCHAR(MAX) NOT NULL,
                        ReadIdsJson NVARCHAR(MAX) NULL,
                        UpdatedAt DATETIME2 NOT NULL CONSTRAINT DF_NotifPref_Updated DEFAULT SYSUTCDATETIME()
                    );
                END;

                IF OBJECT_ID('dbo.T_FinancialScenario', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_FinancialScenario (
                        ScenarioId INT IDENTITY(1,1) PRIMARY KEY,
                        UserId INT NOT NULL,
                        Name NVARCHAR(120) NOT NULL,
                        PlannedExpense DECIMAL(18,2) NOT NULL CONSTRAINT DF_Scen_PlanExp DEFAULT 0,
                        SavingsDelta DECIMAL(18,2) NOT NULL CONSTRAINT DF_Scen_Sav DEFAULT 0,
                        ExtraIncome DECIMAL(18,2) NOT NULL CONSTRAINT DF_Scen_Inc DEFAULT 0,
                        RecurringDelta DECIMAL(18,2) NOT NULL CONSTRAINT DF_Scen_Rec DEFAULT 0,
                        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Scen_Created DEFAULT SYSUTCDATETIME()
                    );
                END;

                IF OBJECT_ID('dbo.T_SavingsGoal', 'U') IS NOT NULL
                BEGIN
                    IF COL_LENGTH('dbo.T_SavingsGoal', 'Status') IS NULL
                        ALTER TABLE dbo.T_SavingsGoal ADD Status NVARCHAR(20) NOT NULL CONSTRAINT DF_Goal_Status DEFAULT N'Active';
                    IF COL_LENGTH('dbo.T_SavingsGoal', 'MonthlyTarget') IS NULL
                        ALTER TABLE dbo.T_SavingsGoal ADD MonthlyTarget DECIMAL(18,2) NULL;
                END;

                IF OBJECT_ID('dbo.T_Transaction', 'U') IS NOT NULL
                BEGIN
                    IF COL_LENGTH('dbo.T_Transaction', 'AccountingType') IS NULL
                        ALTER TABLE dbo.T_Transaction ADD AccountingType NVARCHAR(40) NOT NULL CONSTRAINT DF_Tx_AcctType DEFAULT N'Normal';
                    IF COL_LENGTH('dbo.T_Transaction', 'TargetPaymentMethod') IS NULL
                        ALTER TABLE dbo.T_Transaction ADD TargetPaymentMethod NVARCHAR(50) NULL;
                    IF COL_LENGTH('dbo.T_Transaction', 'CurrencyCode') IS NULL
                        ALTER TABLE dbo.T_Transaction ADD CurrencyCode NVARCHAR(10) NOT NULL CONSTRAINT DF_Tx_Curr DEFAULT N'THB';
                    IF COL_LENGTH('dbo.T_Transaction', 'OriginalAmount') IS NULL
                        ALTER TABLE dbo.T_Transaction ADD OriginalAmount DECIMAL(18,2) NULL;
                    IF COL_LENGTH('dbo.T_Transaction', 'ExchangeRate') IS NULL
                        ALTER TABLE dbo.T_Transaction ADD ExchangeRate DECIMAL(18,6) NOT NULL CONSTRAINT DF_Tx_ExRate DEFAULT 1.0;
                END;

                IF OBJECT_ID('dbo.T_User', 'U') IS NOT NULL
                BEGIN
                    IF COL_LENGTH('dbo.T_User', 'FailedLoginAttempts') IS NULL
                        ALTER TABLE dbo.T_User ADD FailedLoginAttempts INT NOT NULL CONSTRAINT DF_User_FailLogin DEFAULT 0;
                    IF COL_LENGTH('dbo.T_User', 'LockoutUntilUtc') IS NULL
                        ALTER TABLE dbo.T_User ADD LockoutUntilUtc DATETIME2 NULL;
                    IF COL_LENGTH('dbo.T_User', 'TokenVersion') IS NULL
                        ALTER TABLE dbo.T_User ADD TokenVersion INT NOT NULL CONSTRAINT DF_User_TokenVer DEFAULT 1;
                END;

                IF OBJECT_ID('dbo.T_AuditLog', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_AuditLog (
                        AuditId INT IDENTITY(1,1) PRIMARY KEY,
                        UserId INT NOT NULL,
                        ActionType NVARCHAR(60) NOT NULL,
                        EntityType NVARCHAR(60) NOT NULL,
                        EntityId NVARCHAR(60) NULL,
                        SafeSummary NVARCHAR(400) NOT NULL,
                        CorrelationId NVARCHAR(80) NULL,
                        TimestampUtc DATETIME2 NOT NULL CONSTRAINT DF_Audit_Ts DEFAULT SYSUTCDATETIME()
                    );
                END;

                IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_T_AuditLog_User_Ts' AND object_id = OBJECT_ID('dbo.T_AuditLog'))
                BEGIN
                    CREATE INDEX IX_T_AuditLog_User_Ts ON dbo.T_AuditLog (UserId, TimestampUtc DESC);
                END;

                IF OBJECT_ID('dbo.T_DuplicateDecision', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_DuplicateDecision (
                        DecisionId INT IDENTITY(1,1) PRIMARY KEY,
                        UserId INT NOT NULL,
                        SignatureKey NVARCHAR(200) NOT NULL,
                        Decision NVARCHAR(30) NOT NULL,
                        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_DupDec_At DEFAULT SYSUTCDATETIME()
                    );
                END;

                IF OBJECT_ID('dbo.T_WalletCurrency', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_WalletCurrency (
                        WalletCurrencyId INT IDENTITY(1,1) PRIMARY KEY,
                        UserId INT NOT NULL,
                        WalletName NVARCHAR(80) NOT NULL,
                        CurrencyCode NVARCHAR(10) NOT NULL CONSTRAINT DF_WC_Code DEFAULT N'THB',
                        ManualExchangeRate DECIMAL(18,6) NOT NULL CONSTRAINT DF_WC_Rate DEFAULT 1.0,
                        UpdatedAt DATETIME2 NOT NULL CONSTRAINT DF_WC_Upd DEFAULT SYSUTCDATETIME(),
                        CONSTRAINT UQ_T_WalletCurrency_User_Wallet UNIQUE (UserId, WalletName)
                    );
                END;

                IF OBJECT_ID('dbo.T_Milestone', 'U') IS NULL
                BEGIN
                    CREATE TABLE dbo.T_Milestone (
                        MilestoneId INT IDENTITY(1,1) PRIMARY KEY,
                        UserId INT NOT NULL,
                        Title NVARCHAR(150) NOT NULL,
                        Category NVARCHAR(60) NOT NULL,
                        Description NVARCHAR(400) NULL,
                        IsArchived BIT NOT NULL CONSTRAINT DF_Ms_Arch DEFAULT 0,
                        CompletedDate DATE NOT NULL CONSTRAINT DF_Ms_Date DEFAULT CAST(GETDATE() AS DATE),
                        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Ms_Created DEFAULT SYSUTCDATETIME()
                    );
                END;";

            using var cmd = new SqlCommand(sql, conn);
            await cmd.ExecuteNonQueryAsync();

            lock (_initLock)
            {
                _initialized = true;
            }
        }
    }
}
