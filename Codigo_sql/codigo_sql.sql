-- Só use se quiser alterar rapido criando de novo a tabela
drop table Usuario;
drop database sistema_ambiental;

-- Só use se quiser testar resetando os valores e crialos de novo em cada teste de rodagem
delete from usuario;
delete from imagens;
delete from biometria_facial;
delete from dashboard_data;
-- --------------------------------------------------------------------------------------------------------------------------------------------
CREATE DATABASE IF NOT EXISTS sistema_ambiental;
USE sistema_ambiental;

-- Tabela principal de usuários
CREATE TABLE IF NOT EXISTS Usuario (
id INT AUTO_INCREMENT PRIMARY KEY,
nome VARCHAR(255) NOT NULL,
email VARCHAR(255) NOT NULL UNIQUE,
senha VARCHAR(255) NOT NULL, -- Tamanho corrigido
nivel_acesso INT NOT NULL
);

CREATE TABLE IF NOT EXISTS biometria_facial (
id INT AUTO_INCREMENT PRIMARY KEY,
user_id INT NOT NULL,
face_encoding BLOB,
FOREIGN KEY (user_id) REFERENCES Usuario(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS imagens (
id INT AUTO_INCREMENT PRIMARY KEY,
user_id INT,
file_path VARCHAR(255) NOT NULL,
upload_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
FOREIGN KEY (user_id) REFERENCES Usuario(id) ON DELETE CASCADE
);
-- ---------------------------------------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS dashboard_data (
id INT AUTO_INCREMENT PRIMARY KEY,
nivel_acesso INT NOT NULL,
tipo VARCHAR(50) NOT NULL,
titulo VARCHAR(255) NOT NULL,
subtitulo VARCHAR(255),
valor VARCHAR(255),
icone VARCHAR(255),
cor VARCHAR(50),
detalhes JSON,
data_atualizacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Inserindo dados do Dashboard Nível 1 (Acesso Básico)
INSERT INTO dashboard_data (nivel_acesso, tipo, titulo, valor, icone, cor, detalhes) VALUES
(1, 'card', 'Áreas Monitoradas', '1', 'fas fa-seedling', 'access-card', NULL),
(1, 'card', 'Regiões em Situação Crítica', '0', 'fas fa-exclamation-triangle', 'critical-card', NULL),
(1, 'card', 'Ocorrências Ambientais Ativas', '0', 'fas fa-balance-scale', 'violation-card', NULL),
(1, 'card', 'Substâncias Tóxicas Proibidas', '0', 'fas fa-ban', 'forbidden-card', NULL),
(1, 'alerta', 'Acesso Limitado - Nível 1', 'Alguns relatórios ambientais estão restritos. Informações completas disponíveis apenas para níveis 2 e 3.', 'fas fa-exclamation-circle', 'info', NULL),
-- Relatório exemplo nível 1
(1, 'relatorio', 'Reserva Ecológica Boa Vista', 'Projeto de Conservação Ambiental', 'fas fa-leaf', 'access-card', '{"localizacao": "Mato Grosso do Sul", "area_protegida": "1.500 hectares", "qualidade_da_agua": "Boa", "ultima_inspecao": "14/01/2024"}');

-- Inserindo dados do Dashboard Nível 2 (Supervisão)
INSERT INTO dashboard_data (nivel_acesso, tipo, titulo, valor, icone, cor, detalhes) VALUES
(2, 'card', 'Áreas de Preservação Monitoradas', '52', 'fas fa-chart-bar', 'access-card', NULL),
(2, 'card', 'Alertas de Desmatamento', '12', 'fas fa-exclamation-triangle', 'critical-card', NULL),
(2, 'card', 'Infrações Ambientais Graves', '4', 'fas fa-balance-scale', 'violation-card', NULL),
(2, 'card', 'Uso Irregular de Agrotóxicos', '8', 'fas fa-ban', 'forbidden-card', NULL),
(2, 'alerta', 'Acesso Total ao Nível 2', 'Você tem permissão para visualizar todos os relatórios ambientais e operacionais.', 'fas fa-check-circle', 'success', NULL),
-- Relatórios exemplo nível 2
(2, 'relatorio', 'Relatório de Monitoramento Ambiental Q2', 'Análise de Emissões e Qualidade do Solo', 'fas fa-file-alt', NULL, '{"ultima_atualizacao": "18/08/2025", "responsavel": "João P. Lima"}'),
(2, 'relatorio', 'Mapeamento de Áreas de Risco', 'Identificação de Desmatamento e Poluição', 'fas fa-map-marked-alt', NULL, '{"regiao": "Centro-Oeste", "status": "Atualizado"}');

-- Inserindo dados do Dashboard Nível 3 (Gestão Estratégica)
INSERT INTO dashboard_data (nivel_acesso, tipo, titulo, valor, icone, cor, detalhes) VALUES
(3, 'card', 'Metas de Sustentabilidade', '95%', 'fas fa-bullseye', 'access-card', NULL),
(3, 'card', 'Parcerias Ecológicas', '8', 'fas fa-handshake', 'critical-card', NULL),
(3, 'card', 'Risco Ambiental', 'Baixo', 'fas fa-balance-scale-right', 'violation-card', NULL),
(3, 'card', 'Conformidade com Leis Ambientais', '100%', 'fas fa-shield-alt', 'forbidden-card', NULL),
(3, 'alerta', 'Acesso Total ao Nível 3', 'Você tem permissão para visualizar análises estratégicas e dados confidenciais de impacto ambiental.', 'fas fa-check-double', 'success', NULL),
-- Relatórios exemplo nível 3
(3, 'relatorio', 'Desempenho Ambiental Q3', 'Relatório de Sustentabilidade e Indicadores ESG', 'fas fa-chart-pie', NULL, '{"redução_emissões": "15% YoY", "energia_renovavel": "68%"}'),
(3, 'relatorio', 'Plano de Expansão Sustentável', 'Estratégias de Preservação e Recuperação de Áreas', 'fas fa-project-diagram', NULL, '{"regioes_prioritarias": "Amazônia e Cerrado", "equipe_responsavel": "25 Especialistas"}');

-- selecionar a tabela para visualizar os usuarios
select * from usuario;
select * from imagens;
select * from dashboard_data;
select * from biometria_facial;