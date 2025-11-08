import os
import cv2
import face_recognition
import json
import base64
import numpy as np
import mysql.connector
from mysql.connector import pooling
from flask import Flask, request, jsonify
from flask_cors import CORS
from werkzeug.security import generate_password_hash, check_password_hash
from concurrent.futures import ThreadPoolExecutor
import threading
import mediapipe as mp

# Inicializa o Flask e o CORS
app = Flask(__name__)
CORS(app)

# --- INÍCIO: COMPONENTES APRIMORADOS PARA VERIFICAÇÃO DE QUALIDADE ---
mp_face_mesh = mp.solutions.face_mesh
face_mesh = mp_face_mesh.FaceMesh(static_image_mode=True, max_num_faces=1, min_detection_confidence=0.5)

KEY_LANDMARK_INDEXES = {
    "nose_tip": 1,
    "chin": 152,
    "forehead_top": 10,
    "left_eyebrow": 336,
    "right_eyebrow": 107,
    "left_cheek": 234,
    "right_cheek": 454,
    "upper_lip": 0,
    "left_eye": [33, 160, 158, 133, 153, 144],
    "right_eye": [362, 385, 387, 263, 373, 380],
}

def check_image_quality(image):
    if image is None:
        return False, "Imagem inválida."
    
    gray_image = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    brightness = np.mean(gray_image)
    if brightness < 70:
        return False, "O ambiente está muito escuro. Por favor, melhore a iluminação."
    if brightness > 180:
        return False, "O ambiente está muito claro. Por favor, reduza a luz direta no rosto."
    
    rgb_image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
    results = face_mesh.process(rgb_image)
    
    if not results.multi_face_landmarks:
        return False, "Nenhum rosto detectado com clareza. Verifique se está centralizado e sem obstruções."
    
    # --- NOVO TRECHO PARA VERIFICAR A DISTÂNCIA ---
    landmarks = results.multi_face_landmarks[0].landmark
    
    all_x = [lm.x for lm in landmarks]
    all_y = [lm.y for lm in landmarks]
    
    min_x, max_x = min(all_x), max(all_x)
    min_y, max_y = min(all_y), max(all_y)
    
    face_width = max_x - min_x
    face_height = max_y - min_y
    face_area = face_width * face_height 
    
    MIN_AREA_THRESHOLD = 0.08  # 8% da tela
    MAX_AREA_THRESHOLD = 0.30  # 30% da tela

    if face_area < MIN_AREA_THRESHOLD:
        return False, "Rosto muito distante. Por favor, aproxime-se da câmera."
    if face_area > MAX_AREA_THRESHOLD:
        return False, "Rosto muito próximo. Por favor, afaste-se um pouco."
    # --- FIM DO NOVO TRECHO ---
    
    try:
        nose_tip_y = landmarks[KEY_LANDMARK_INDEXES["nose_tip"]].y
        upper_lip_y = landmarks[KEY_LANDMARK_INDEXES["upper_lip"]].y
        chin_y = landmarks[KEY_LANDMARK_INDEXES["chin"]].y
        nose_to_chin_dist = chin_y - nose_tip_y
        nose_to_lip_dist = upper_lip_y - nose_tip_y
        if nose_to_chin_dist > 0.1:
            lip_position_ratio = nose_to_lip_dist / nose_to_chin_dist
            if lip_position_ratio < 0.15:
                return False, "Máscara detectada. Por favor, remova-a para continuar."
    except (IndexError, KeyError):
        return False, "Não foi possível analisar a geometria do rosto. Verifique se há obstruções."
    
    return True, "Imagem de boa qualidade."


# Configurações do Banco de Dados com Connection Pool
DB_CONFIG = {
    'host': 'localhost',
    'user': 'root',
    'password': '12345',
    'database': 'sistema_ambiental',
    'pool_name': 'my_pool',
    'pool_size': 5
}
db_connection_pool = pooling.MySQLConnectionPool(**DB_CONFIG)

UPLOAD_FOLDER = 'uploads'
if not os.path.exists(UPLOAD_FOLDER):
    os.makedirs(UPLOAD_FOLDER)

def create_db_connection():
    return db_connection_pool.get_connection()

def decode_base64_image(base64_string):
    try:
        _, encoded = base64_string.split(',', 1)
        image_bytes = base64.b64decode(encoded)
        np_arr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
        return img
    except Exception as e:
        print(f"Erro ao decodificar a imagem Base64: {e}")
        return None

def _save_image_to_file(image_data):
    try:
        image_bytes = base64.b64decode(image_data.split(',')[1])
        filename = f"{np.random.randint(10000000, 99999999)}.jpg"
        filepath = os.path.join(UPLOAD_FOLDER, filename)
        with open(filepath, 'wb') as f:
            f.write(image_bytes)
        return filepath
    except Exception as e:
        print(f"Erro ao salvar a imagem: {e}")
        return None

def get_user_content(nivel_acesso):
    """
    Retorna o conteúdo específico baseado no nível de acesso do usuário.
    Esta função estava no código antigo e foi adicionada para manter compatibilidade.
    """
    contents = {
        1: {
            "title": "Informações Gerais",
            "message": "Bem-vindo ao Sistema Ambiental. Aqui você encontra dados de acesso público, como notícias sobre sustentabilidade e eventos."
        },
        2: {
            "title": "Acesso Restrito",
            "message": "Bem-vindo, Diretor. Você tem acesso a relatórios confidenciais, estatísticas de projetos em andamento e planos estratégicos."
        },
        3: {
            "title": "Acesso Exclusivo",
            "message": "Bem-vindo, Ministro. Acesso total a todos os dados do sistema, incluindo relatórios executivos e informações sigilosas."
        }
    }
    return contents.get(nivel_acesso, {"title": "Nível não definido", "message": "Seu nível de acesso não tem conteúdo associado."})

# --- Rotas da API ---

@app.route('/')
def index():
    return "API do Sistema Ambiental - Online"

@app.route('/get-dashboard-data/<int:nivel_acesso>', methods=['GET'])
def get_dashboard_data(nivel_acesso):
    """
    Busca os dados do dashboard baseado no nível de acesso do usuário.
    Para nível 3, inclui dados de níveis inferiores (1 e 2) para acesso total.
    Mantém a mesma funcionalidade do código antigo.
    """
    db_connection = None
    cursor = None
    try:
        db_connection = create_db_connection()
        cursor = db_connection.cursor(dictionary=True)
        
        # Ajuste na query: para nível 3, busca níveis <= 3 (inclui 1, 2 e 3)
        # Para outros níveis, busca apenas o exato
        # Para todos os níveis, buscar dados do próprio nível E do nível 1 (público)
        if nivel_acesso == 1:
            cursor.execute(
                "SELECT * FROM dashboard_data WHERE nivel_acesso = 1 ORDER BY tipo, id"
            )
        elif nivel_acesso == 2:
            cursor.execute(
                "SELECT * FROM dashboard_data WHERE nivel_acesso IN (1, 2) ORDER BY nivel_acesso, tipo, id"
            )
        else:  # nivel_acesso == 3
            cursor.execute(
                "SELECT * FROM dashboard_data WHERE nivel_acesso IN (1, 2, 3) ORDER BY nivel_acesso, tipo, id"
            )

        
        dashboard_data = cursor.fetchall()
        
        if not dashboard_data:
            return jsonify({"success": False, "message": "Nenhum dado encontrado para este nível de acesso."}), 404
        
        # Organiza os dados por tipo e nível (agora pode ter múltiplos níveis para o 3)
        organized_data = {
            'cards': [],
            'alertas': [],
            'propriedades': [],
            'relatorios': []
        }
        
        for item in dashboard_data:
            item['nivel'] = item['nivel_acesso']  
            if item.get('detalhes'):
                try:
                    if isinstance(item['detalhes'], str):
                        item['detalhes'] = json.loads(item['detalhes'])
                except (json.JSONDecodeError, TypeError):
                    item['detalhes'] = None
            
            # Organiza por tipo
            tipo = item.get('tipo')
            if tipo == 'card':
                organized_data['cards'].append(item)
            elif tipo == 'alerta':
                organized_data['alertas'].append(item)
            elif tipo == 'propriedade':
                organized_data['propriedades'].append(item)
            elif tipo == 'relatorio':
                organized_data['relatorios'].append(item)
        
        print(f"DEBUG: Dados organizados para nível {nivel_acesso}: {len(dashboard_data)} itens totais de níveis {min(dashboard_data, key=lambda x: x['nivel_acesso'])['nivel_acesso']} a {nivel_acesso}")
        
        return jsonify({
            "success": True,
            "nivel_acesso": nivel_acesso,
            "data": organized_data
        })
        
    except Exception as e:
        print(f"Erro ao buscar dados do dashboard: {e}")
        return jsonify({"success": False, "message": f"Erro interno do servidor: {e}"}), 500
    finally:
        if cursor:
            cursor.close()
        if db_connection and db_connection.is_connected():
            db_connection.close()

@app.route('/register', methods=['POST'])
def register():
    db_connection = None
    cursor = None
    try:
        data = request.get_json()
        nome = data.get('nome')
        email = data.get('email')
        senha = data.get('senha')
        confirm_senha = data.get('confirma_senha')
        nivel_acesso = data.get('nivel_acesso')
        images_data = data.get('images', [])

        if not all([nome, email, senha, confirm_senha, nivel_acesso, images_data]):
            return jsonify({"success": False, "message": "Por favor, preencha todos os campos e forneça imagens."}), 400
        
        if senha != confirm_senha:
            return jsonify({"success": False, "message": "As senhas não coincidem."}), 400

        db_connection = create_db_connection()
        cursor = db_connection.cursor()

        cursor.execute("SELECT id FROM Usuario WHERE email = %s", (email,))
        if cursor.fetchone():
            return jsonify({"success": False, "message": "E-mail já cadastrado."}), 409

        limites_de_nivel = {3: 1, 2: 2}
        if nivel_acesso in limites_de_nivel:
            cursor.execute("SELECT COUNT(id) FROM Usuario WHERE nivel_acesso = %s", (nivel_acesso,))
            current_count = cursor.fetchone()[0]
            if current_count >= limites_de_nivel[nivel_acesso]:
                return jsonify({"success": False, "message": f"Limite de usuários para o nível de acesso {nivel_acesso} foi atingido."}), 409

        hashed_senha = generate_password_hash(senha)
        all_landmarks = []
        all_image_paths = []

        for img_base64 in images_data:
            image = decode_base64_image(img_base64)

            is_ok, message = check_image_quality(image)
            if not is_ok:
                print(f"DEBUG: Imagem ignorada no cadastro: {message}")
                continue

            rgb_image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)

            face_locations = face_recognition.face_locations(rgb_image)
            
            if not face_locations:
                continue 

            face_encoding = face_recognition.face_encodings(rgb_image, face_locations)[0]

            landmarks_bytes = face_encoding.tobytes()
            all_landmarks.append(landmarks_bytes)

            filepath = _save_image_to_file(img_base64)
            if filepath:
                all_image_paths.append(filepath)

        if not all_landmarks:
            return jsonify({"success": False, "message": "Nenhuma das imagens fornecidas passou na verificação de qualidade. Tente novamente."}), 400
        
        cursor.execute("INSERT INTO Usuario (nome, email, senha, nivel_acesso) VALUES (%s, %s, %s, %s)", (nome, email, hashed_senha, nivel_acesso))
        user_id = cursor.lastrowid

        if all_landmarks:
            landmarks_data = [(user_id, lb) for lb in all_landmarks]
            cursor.executemany("INSERT INTO biometria_facial (user_id, face_encoding) VALUES (%s, %s)", landmarks_data)
        
        if all_image_paths:
            images_data = [(user_id, path) for path in all_image_paths]
            cursor.executemany("INSERT INTO imagens (user_id, file_path) VALUES (%s, %s)", images_data)

        db_connection.commit()
        return jsonify({"success": True, "message": "Usuário registrado com sucesso."})

    except Exception as e:
        print(f"Erro no registro: {e}")
        return jsonify({"success": False, "message": f"Erro interno do servidor: {e}"}), 500
    finally:
        if cursor:
            cursor.close()
        if db_connection and db_connection.is_connected():
            db_connection.close()

@app.route('/login-email', methods=['POST'])
def login_with_email():
    """
    Login por email ajustado para incluir o conteúdo baseado no nível de acesso,
    assim como no código antigo.
    """
    db_connection = None
    cursor = None
    try:
        data = request.get_json()
        email = data.get('email')
        senha = data.get('senha')
        if not all([email, senha]):
            return jsonify({"success": False, "message": "E-mail e senha são obrigatórios."}), 400
        
        db_connection = create_db_connection()
        cursor = db_connection.cursor(dictionary=True)
        cursor.execute("SELECT id, nome, senha, nivel_acesso FROM Usuario WHERE email = %s", (email,))
        user = cursor.fetchone()
        
        if user and check_password_hash(user['senha'], senha):
            # Busca o conteúdo específico para o nível de acesso
            content = get_user_content(user['nivel_acesso'])
            
            return jsonify({
                "success": True,
                "message": "Login por e-mail bem-sucedido!",
                "user": {
                    "id": user['id'],
                    "nome": user['nome'],
                    "email": email,
                    "nivel_acesso": user['nivel_acesso'],
                    "content": content
                }
            })
        else:
            return jsonify({"success": False, "message": "Credenciais inválidas."}), 401
    except Exception as e:
        print(f"Erro no login por e-mail: {e}")
        return jsonify({"success": False, "message": f"Erro interno do servidor: {e}"}), 500
    finally:
        if cursor:
            cursor.close()
        if db_connection and db_connection.is_connected():
            db_connection.close()

@app.route('/authenticate', methods=['POST'])
def authenticate():
    db_connection = None
    cursor = None
    try:
        data = request.get_json()
        image_data = data.get('image')
        if not image_data:
            return jsonify({"success": False, "message": "Nenhuma imagem fornecida."}), 400
        
        image = decode_base64_image(image_data)
        
        is_ok, message = check_image_quality(image)
        if not is_ok:
            return jsonify({"success": False, "message": message}), 400

        rgb_image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
        face_locations = face_recognition.face_locations(rgb_image)

        if not face_locations:
            return jsonify({"success": False, "message": "Nenhum rosto detectado na imagem."}), 400

        login_encoding = face_recognition.face_encodings(rgb_image, face_locations)[0]

        db_connection = create_db_connection()
        cursor = db_connection.cursor(dictionary=True)
        
        cursor.execute("SELECT user_id, face_encoding FROM biometria_facial")
        stored_data = cursor.fetchall()
        
        if not stored_data:
             return jsonify({"success": False, "message": "Nenhum usuário cadastrado no sistema."}), 404

        saved_encodings = []
        user_ids_list = []
        
        for row in stored_data:
            embedding_bytes = row['face_encoding']
            saved_encoding = np.frombuffer(embedding_bytes, dtype=np.float64)
            
            saved_encodings.append(saved_encoding)
            user_ids_list.append(row['user_id'])

        print(f"DEBUG: Comparando login com {len(saved_encodings)} rostos cadastrados...")

        TOLERANCE_LEVEL = 0.50
        MIN_MATCHES_REQUIRED = 2

        matches = face_recognition.compare_faces(saved_encodings, login_encoding, tolerance=TOLERANCE_LEVEL)
        print(f"DEBUG: Resultados da comparação (matches): {matches}")

        num_matches = sum(matches)
        print(f"DEBUG: Número de matches encontrados: {num_matches}")

        match_found = False
        user_id = None

        if num_matches >= MIN_MATCHES_REQUIRED:
          try:
                first_match_index = matches.index(True)
                user_id = user_ids_list[first_match_index]
                match_found = True
                print(f"DEBUG: Match confirmado para user_id {user_id} (requerido >= {MIN_MATCHES_REQUIRED}, encontrado {num_matches})")
          except ValueError:
                print("ERRO INESPERADO: num_matches >= min, mas matches.index(True) falhou.")
                match_found = False
        else:
          print(f"DEBUG: Match NEGADO (requerido >= {MIN_MATCHES_REQUIRED}, encontrado {num_matches})")
          match_found = False

        if match_found and user_id is not None:
          cursor.execute("SELECT id, nome, email, nivel_acesso FROM Usuario WHERE id = %s", (user_id,))
          user_info = cursor.fetchone()

          if not user_info:
               print(f"ERRO: user_id {user_id} encontrado nos matches, mas não existe na tabela Usuario.")
               return jsonify({"success": False, "message": "Erro de consistência de dados. Acesso negado."}), 500

          content = get_user_content(user_info['nivel_acesso'])
          return jsonify({
              "success": True,
              "message": "Autenticação facial bem-sucedida!",
              "user": {
                  "id": user_info['id'],
                  "nome": user_info['nome'],
                  "email": user_info['email'],
                  "nivel_acesso": user_info['nivel_acesso'],
                  "content": content
              }
          })
        else:
          return jsonify({"success": False, "message": "Rosto não reconhecido ou confirmação insuficiente. Acesso negado."}), 401
            
    except Exception as e:
        print(f"Erro na autenticação: {e}")
        return jsonify({"success": False, "message": f"Erro interno do servidor: {e}"}), 500
    finally:
        if cursor:
            cursor.close()
        if db_connection and db_connection.is_connected():
            db_connection.close()

@app.route('/check-face-existence', methods=['POST'])
def check_face_existence():
    db_connection = None
    cursor = None
    try:
        data = request.get_json()
        image_data = data.get('image')
        if not image_data:
            return jsonify({"success": False, "message": "Nenhuma imagem fornecida."}), 400
        
        image = decode_base64_image(image_data)
        is_ok, message = check_image_quality(image)
        if not is_ok:
            return jsonify({"success": False, "message": message}), 400
        
        rgb_image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
        face_locations = face_recognition.face_locations(rgb_image)

        if not face_locations:
            return jsonify({"success": False, "message": "Nenhum rosto detectado na imagem."}), 400

        current_encoding = face_recognition.face_encodings(rgb_image, face_locations)[0]

        db_connection = create_db_connection()
        cursor = db_connection.cursor(dictionary=True)
        cursor.execute("SELECT user_id, face_encoding FROM biometria_facial")
        stored_data = cursor.fetchall()

        if not stored_data:
             return jsonify({"success": True, "exists": False, "message": "Rosto não encontrado."})

        saved_encodings = [np.frombuffer(row['face_encoding'], dtype=np.float64) for row in stored_data]
        
        matches = face_recognition.compare_faces(saved_encodings, current_encoding, tolerance=0.50)
        
        if True in matches:
            return jsonify({"success": True, "exists": True, "message": "Rosto já cadastrado."})
        else:
            return jsonify({"success": True, "exists": False, "message": "Rosto não encontrado."})
            
    except Exception as e:
        print(f"Erro na verificação de face: {e}")
        return jsonify({"success": False, "message": f"Erro interno do servidor: {e}"}), 500
    finally:
        if cursor:
            cursor.close()
        if db_connection and db_connection.is_connected():
            db_connection.close()

@app.route('/check-user-data', methods=['POST'])
def check_user_data():
    """
    Verifica se o nome ou e-mail já estão em uso no banco de dados.
    """
    db_connection = None
    cursor = None
    try:
        data = request.get_json()
        nome = data.get('nome')
        email = data.get('email')
        if not nome and not email:
            return jsonify({"success": False, "message": "Nome ou e-mail são obrigatórios para a verificação."}), 400
        
        db_connection = create_db_connection()
        cursor = db_connection.cursor(dictionary=True)

        if nome:
            cursor.execute("SELECT id FROM Usuario WHERE nome = %s", (nome,))
            if cursor.fetchone():
                return jsonify({"success": True, "field": "nome", "exists": True, "message": "Nome de usuário já existe."})
        
        if email:
            cursor.execute("SELECT id FROM Usuario WHERE email = %s", (email,))
            if cursor.fetchone():
                return jsonify({"success": True, "field": "email", "exists": True, "message": "E-mail já cadastrado."})
        
        return jsonify({"success": True, "exists": False, "message": "Nome e e-mail estão disponíveis."})
    except Exception as e:
        print(f"Erro na verificação de dados do usuário: {e}")
        return jsonify({"success": False, "message": f"Erro interno do servidor: {e}"}), 500
    finally:
        if cursor:
            cursor.close()
        if db_connection and db_connection.is_connected():
            db_connection.close()

if __name__ == '__main__':
    try:
        app.run(debug=True, host='0.0.0.0', port=5000)
    finally:
        face_mesh.close()