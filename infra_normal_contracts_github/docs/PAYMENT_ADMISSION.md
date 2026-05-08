# Payment Admission Reference

Normal contracts can name a payment admission reference.

The public reference exists so a reviewer can see that an intent was admitted
for a product action. It does not execute custody, settlement, market movement,
or downstream state change.

## Public Fields

- intent identifier;
- writer identifier;
- product action;
- writer economy identifier;
- Infra settlement denomination;
- amount in micro-units;
- worldview identifier;
- reason tag.

## Public Limits

The payment admission reference is a review envelope. Production settlement,
accounting, custody, and policy remain outside this public package.
