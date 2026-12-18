export interface BankAccountCreatedResponse {
    id: string;
    accountHoldername: string;
    bankName: string;
    branchName: string;
    accountNumber: string;
    IFSCCode: string;
    status: string;
}

export interface BankAccount {
    id: string;
    userId: string;
    accountHoldername: string;
    bankName: string;
    branchName: string;
    accountNumber: string;
    IFSCCode: string;
    status: boolean;
    accountType: string;
    openingBalance: number;
    currentBalance: number;
    asOnDate: string;
    createdAt: string;
}

export interface BankAccountFormData {
    id?: string;
    userId?: string;
    accountHoldername: string;
    bankName: string;
    branchName: string;
    accountNumber: string;
    IFSCCode: string;
    status?: boolean;
    accountType: string;
    openingBalance: number;
}

// Money added to a bank account from a loan, borrowing or other outside source
export interface BankDeposit {
    id: string;
    bankAccountId: string;
    amount: number;
    source: string;
    depositDate: string;
    notes: string | null;
    createdBy: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface BankDepositSummary {
    totalAmount: number;
    totalDeposits: number;
}