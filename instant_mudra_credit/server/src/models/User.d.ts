declare function formatUserResponse(row: any): {
    id: any;
    name: any;
    email: any;
    number: any;
    phone: any;
    role: any;
    dbRole: any;
    status: any;
    lastLoginAt: any;
    createdAt: any;
};
export declare const UserModel: {
    verifyPassword(candidatePassword: any, storedPassword: any): any;
    findByEmail(email: any): Promise<any>;
    findById(id: any): Promise<any>;
    create({ email, name, role, password }: {
        email: any;
        name: any;
        password: any;
        role: any;
    }): Promise<any>;
    updateLastLogin(id: any): Promise<void>;
    getAll(): Promise<any>;
    formatUserResponse: typeof formatUserResponse;
};
export {};
