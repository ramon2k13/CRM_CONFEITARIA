import React from "react";

const AccessRequests = () => {
  return (
    <div style={{ padding: "24px" }}>
      <h1>Solicitações de Acesso</h1>

      <p>
        Gerencie aqui as solicitações de acesso ao sistema.
      </p>

      <div
        style={{
          marginTop: "20px",
          padding: "16px",
          border: "1px solid #ddd",
          borderRadius: "8px",
          backgroundColor: "#fff",
        }}
      >
        <h3>Nenhuma solicitação encontrada</h3>
        <p>Não há solicitações de acesso pendentes no momento.</p>
      </div>
    </div>
  );
};

export default AccessRequests;