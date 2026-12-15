
## 5. Middleware

### What is middleware?
A function that intercepts dispatched actions before they reach the reducer.

```
dispatch(action) → middleware1 → middleware2 → reducer → new state
```

### Default middleware in RTK:
- **redux-thunk** — allows dispatching functions (async logic)
- **Serializable check** — warns if non-serializable values in state/actions (dev only)
- **Immutability check** — warns if state was mutated outside reducers (dev only)

### Custom middleware example
