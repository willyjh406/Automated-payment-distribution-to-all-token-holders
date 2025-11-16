import { describe, expect, it } from "vitest";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const user1 = accounts.get("wallet_1")!;
const user2 = accounts.get("wallet_2")!;

describe("Payment Distribution Contract", () => {
  it("sets initial token balances", () => {
    const { result } = simnet.callPublicFn(
      "AutoPayment_Disttoken",
      "set-balance",
      [Cl.principal(user1), Cl.uint(500000)],
      deployer
    );
    expect(result).toBeOk(Cl.bool(true));

    const balance = simnet.callReadOnlyFn(
      "AutoPayment_Disttoken",
      "get-balance",
      [Cl.principal(user1)],
      deployer
    );
    expect(balance.result).toBeUint(500000);
  });

  it("deposits funds to contract", () => {
    const { result } = simnet.callPublicFn(
      "AutoPayment_Disttoken",
      "deposit-funds",
      [Cl.uint(1000000)],
      deployer
    );
    expect(result).toBeOk(Cl.bool(true));
  });

  it("creates a distribution", () => {
    // First deposit funds
    simnet.callPublicFn(
      "AutoPayment_Disttoken",
      "deposit-funds",
      [Cl.uint(1000000)],
      deployer
    );

    const { result } = simnet.callPublicFn(
      "AutoPayment_Disttoken",
      "create-distribution",
      [Cl.uint(500000)],
      deployer
    );
    expect(result).toBeOk(Cl.uint(1));
  });

  it("allows token holders to claim their share", () => {
    // Setup: Set balances
    simnet.callPublicFn(
      "AutoPayment_Disttoken",
      "set-balance",
      [Cl.principal(user1), Cl.uint(500000)],
      deployer
    );
    simnet.callPublicFn(
      "AutoPayment_Disttoken",
      "set-balance",
      [Cl.principal(user2), Cl.uint(500000)],
      deployer
    );

    // Deposit and create distribution
    simnet.callPublicFn(
      "AutoPayment_Disttoken",
      "deposit-funds",
      [Cl.uint(1000000)],
      deployer
    );
    simnet.callPublicFn(
      "AutoPayment_Disttoken",
      "create-distribution",
      [Cl.uint(1000000)],
      deployer
    );

    // User1 claims (should get 50% = 500000)
    const { result } = simnet.callPublicFn(
      "AutoPayment_Disttoken",
      "claim-distribution",
      [Cl.uint(1)],
      user1
    );
    expect(result).toBeOk(Cl.bool(true));
  });

  it("prevents double claiming", () => {
    // Setup
    simnet.callPublicFn(
      "AutoPayment_Disttoken",
      "set-balance",
      [Cl.principal(user1), Cl.uint(500000)],
      deployer
    );
    simnet.callPublicFn(
      "AutoPayment_Disttoken",
      "deposit-funds",
      [Cl.uint(1000000)],
      deployer
    );
    simnet.callPublicFn(
      "AutoPayment_Disttoken",
      "create-distribution",
      [Cl.uint(1000000)],
      deployer
    );

    // First claim
    simnet.callPublicFn(
      "AutoPayment_Disttoken",
      "claim-distribution",
      [Cl.uint(1)],
      user1
    );

    // Second claim should fail
    const { result } = simnet.callPublicFn(
      "AutoPayment_Disttoken",
      "claim-distribution",
      [Cl.uint(1)],
      user1
    );
    expect(result).toBeErr(Cl.uint(103)); // err-already-claimed
  });

  it("calculates correct proportional shares", () => {
    // User1 has 75%, User2 has 25%
    simnet.callPublicFn(
      "AutoPayment_Disttoken",
      "set-balance",
      [Cl.principal(user1), Cl.uint(750000)],
      deployer
    );
    simnet.callPublicFn(
      "AutoPayment_Disttoken",
      "set-balance",
      [Cl.principal(user2), Cl.uint(250000)],
      deployer
    );

    const share1 = simnet.callReadOnlyFn(
      "AutoPayment_Disttoken",
      "calculate-share",
      [Cl.principal(user1), Cl.uint(1000000)],
      deployer
    );
    expect(share1.result).toBeUint(750000);

    const share2 = simnet.callReadOnlyFn(
      "AutoPayment_Disttoken",
      "calculate-share",
      [Cl.principal(user2), Cl.uint(1000000)],
      deployer
    );
    expect(share2.result).toBeUint(250000);
  });

  it("only allows owner to create distributions", () => {
    simnet.callPublicFn(
      "AutoPayment_Disttoken",
      "deposit-funds",
      [Cl.uint(1000000)],
      deployer
    );

    const { result } = simnet.callPublicFn(
      "AutoPayment_Disttoken",
      "create-distribution",
      [Cl.uint(500000)],
      user1
    );
    expect(result).toBeErr(Cl.uint(100)); // err-owner-only
  });

  it("transfers tokens between users", () => {
    // Setup user1 with tokens
    simnet.callPublicFn(
      "AutoPayment_Disttoken",
      "set-balance",
      [Cl.principal(user1), Cl.uint(1000)],
      deployer
    );

    // Transfer from user1 to user2
    const { result } = simnet.callPublicFn(
      "AutoPayment_Disttoken",
      "transfer",
      [Cl.uint(400), Cl.principal(user1), Cl.principal(user2)],
      user1
    );
    expect(result).toBeOk(Cl.bool(true));

    // Check balances
    const balance1 = simnet.callReadOnlyFn(
      "AutoPayment_Disttoken",
      "get-balance",
      [Cl.principal(user1)],
      deployer
    );
    expect(balance1.result).toBeUint(600);

    const balance2 = simnet.callReadOnlyFn(
      "AutoPayment_Disttoken",
      "get-balance",
      [Cl.principal(user2)],
      deployer
    );
    expect(balance2.result).toBeUint(400);
  });
});