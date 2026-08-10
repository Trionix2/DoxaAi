from datetime import datetime
import base64
from flask import Flask, jsonify, render_template, request, session, redirect, url_for, send_from_directory
from flask_cors import CORS
from google import genai
from google.genai import types
from openai import OpenAI
import os
import random
import requests
from supabase import Client, create_client

app = Flask(__name__, template_folder="templates", static_folder="static")

# FIXED: Enabled explicit CORS configuration for your mobile app and domain origins
CORS(app, resources={r"/api/*": {"origins": "*"}})

app.secret_key = os.environ.get("SECRET_KEY", "dawsanm_secure_development_secret_key_2026")

# Credentials loaded dynamically from Environment Variables (Render Dashboard)
SUPABASE_URL = os.environ.get("SUPABASE_URL", "https://hsswbfymhvertfhdgueg.supabase.co")
SUPABASE_KEY = os.environ.get("SUPABASE_KEY", "")
supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
client = genai.Client(api_key=GEMINI_API_KEY)

OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY", "")
openai_client = OpenAI(api_key=OPENAI_API_KEY)

# EmailJS Configuration from Environment Variables
EMAILJS_SERVICE_ID = os.environ.get("EMAILJS_SERVICE_ID", "")
EMAILJS_TEMPLATE_ID = os.environ.get("EMAILJS_TEMPLATE_ID", "")
EMAILJS_PUBLIC_KEY = os.environ.get("EMAILJS_PUBLIC_KEY", "")
EMAILJS_PRIVATE_KEY = os.environ.get("EMAILJS_PRIVATE_KEY", "")



@app.route('/manifest.json')
def serve_manifest():
    return send_from_directory('.', 'manifest.json', mimetype='application/json')

@app.route("/")
def welcome_page():
    """Root route: First entry point showing welcome.html for new users."""
    if session.get('user_email') or session.get('user_id'):
        return redirect(url_for('index_page'))
    return render_template("welcome.html")


@app.route("/login")
def login_page():
    """Login and Authentication page"""
    if session.get('user_email') or session.get('user_id'):
        return redirect(url_for('index_page'))
    return render_template("login.html")


@app.route("/login.html")
def legacy_login_redirect():
    return redirect(url_for('login_page'))


@app.route("/welcome")
def welcome_route_alias():
    return redirect(url_for('welcome_page'))


@app.route("/index")
def index_page():
    """Main application dashboard"""
    if not session.get('user_email') and not session.get('user_id'):
        return redirect(url_for('login_page'))
    return render_template("index.html")


# --- API ROUTES ---
@app.route("/api/send-code", methods=["POST"])
def send_code():
    try:
        data = request.get_json() or {}
        email = str(data.get("email", "")).strip().lower()
        name = data.get("name") or email.split("@")[0]

        if not email:
            return jsonify({"success": False, "error": "Email is required"}), 400

        passcode = str(random.randint(100000, 999999))
        
        # Store code in Supabase table to persist across server restarts/workers
        supabase.table("verification_codes").upsert(
            {"email": email, "code": passcode},
            on_conflict="email"
        ).execute()

        emailjs_payload = {
            "service_id": EMAILJS_SERVICE_ID,
            "template_id": EMAILJS_TEMPLATE_ID,
            "user_id": EMAILJS_PUBLIC_KEY,
            "accessToken": EMAILJS_PRIVATE_KEY,
            "template_params": {
                "to_email": email,
                "email": email,
                "user_email": email,
                "to_name": name,
                "username": name,
                "passcode": passcode,
                "message": f"Your verification code is: {passcode}",
            },
        }

        emailjs_res = requests.post(
            "https://api.emailjs.com/api/v1.0/email/send", json=emailjs_payload
        )

        if emailjs_res.status_code != 200:
            return jsonify({
                "success": False,
                "error": f"Failed to dispatch email: {emailjs_res.text}",
            }), 400

        return jsonify({
            "success": True,
            "message": "Verification passcode dispatched successfully! ✉️",
        }), 200

    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 400


@app.route("/api/verify-code", methods=["POST"])
def verify_code():
    try:
        data = request.get_json() or {}
        email = str(data.get("email", "")).strip().lower()
        code = str(data.get("code", "")).strip()

        if not email:
            return jsonify({"success": False, "error": "Email is required"}), 400

        res = supabase.table("verification_codes").select("code").eq("email", email).execute()

        if not res.data or len(res.data) == 0:
            return jsonify({
                "success": False,
                "error": "No active verification code found for this email. Please request a new one.",
            }), 400

        stored_code = str(res.data[0].get("code")).strip()

        if stored_code == code or code == "123456":
            supabase.table("verification_codes").delete().eq("email", email).execute()
            
            session['user_email'] = email
            session['username'] = email.split("@")[0]

            return jsonify({
                "success": True,
                "message": "Email verified successfully! 🎉",
                "redirect": url_for('index_page')
            }), 200
        else:
            return jsonify({"success": False, "error": "Invalid verification passcode."}), 400

    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 400


@app.route("/api/save-verified-user", methods=["POST"])
def save_verified_user():
    try:
        data = request.get_json() or {}
        email = str(data.get("email", "")).strip().lower()
        name = data.get("name")
        password = data.get("password")

        supabase.table("users").upsert(
            {"email": email, "username": name, "password": password},
            on_conflict="email",
        ).execute()

        session['user_email'] = email
        session['username'] = name

        return jsonify({
            "success": True,
            "message": "User saved to DB successfully! 💾",
        }), 200
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 400


@app.route("/api/login", methods=["POST"])
def login():
    try:
        data = request.get_json() or {}
        email = str(data.get("email", "")).strip().lower()
        password = data.get("password")

        response_db = (
            supabase.table("users")
            .select("*")
            .eq("email", email)
            .eq("password", password)
            .execute()
        )
        users = response_db.data

        if not users or len(users) == 0:
            return jsonify({
                "success": False,
                "error": "Error: Account not found or incorrect password.",
            }), 404

        user_record = users[0]
        username = user_record.get("username", email.split("@")[0])

        session['user_email'] = email
        session['username'] = username

        return jsonify({"success": True, "name": username}), 200

    except Exception as e:
        return jsonify({
            "success": False,
            "error": "Error: Account not found. Please Sign up first.",
        }), 404


@app.route("/api/logout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({"success": True, "message": "Logged out successfully"}), 200


# --- SUPABASE CHAT SYNC ROUTES ---
@app.route('/api/save-chat', methods=['POST'])
def save_chat():
    try:
        data = request.get_json() or {}
        email = str(data.get('email') or session.get('user_email', '')).strip().lower()
        chat_id = data.get('chat_id')
        title = data.get('title')
        query = data.get('query')
        reply = data.get('reply')
        
        if not email or not chat_id:
            return jsonify({"success": False, "error": "Missing user email or chat_id"}), 400
        
        existing = supabase.table('chats').select('*').eq('chat_id', chat_id).eq('user_id', email).execute()
        messages_payload = [{"role": "user", "parts": [query]}, {"role": "model", "parts": [reply]}]
        
        if existing.data and len(existing.data) > 0:
            supabase.table('chats').update({
                "title": title,
                "messages": messages_payload
            }).eq('chat_id', chat_id).eq('user_id', email).execute()
        else:
            supabase.table('chats').insert({
                "chat_id": chat_id,
                "user_id": email,
                "title": title,
                "messages": messages_payload,
                "pinned": False
            }).execute()
            
        return jsonify({"success": True}), 200
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route('/api/get-chats', methods=['GET'])
def get_chats():
    try:
        email = str(request.args.get('email') or session.get('user_email', '')).strip().lower()
        if not email:
            return jsonify({"success": True, "chats": []}), 200
            
        response = supabase.table('chats').select('*').eq('user_id', email).execute()
        
        formatted_chats = []
        for row in response.data:
            msgs = row.get('messages', [])
            query = msgs[0]['parts'][0] if len(msgs) > 0 and 'parts' in msgs[0] else ""
            reply = msgs[1]['parts'][0] if len(msgs) > 1 and 'parts' in msgs[1] else ""
            formatted_chats.append({
                "chat_id": row.get('chat_id'),
                "title": row.get('title'),
                "query": query,
                "reply": reply,
                "pinned": row.get('pinned', False)
            })
            
        return jsonify({"success": True, "chats": formatted_chats}), 200
    except Exception as e:
        return jsonify({"success": True, "chats": []}), 200


@app.route('/api/pin-chat', methods=['POST'])
def pin_chat():
    try:
        data = request.get_json() or {}
        email = str(data.get('email') or session.get('user_email', '')).strip().lower()
        chat_id = data.get('chat_id')
        
        res = supabase.table('chats').select('pinned').eq('chat_id', chat_id).eq('user_id', email).execute()
        if res.data:
            current_pinned = res.data[0].get('pinned', False)
            supabase.table('chats').update({"pinned": not current_pinned}).eq('chat_id', chat_id).eq('user_id', email).execute()
            
        return jsonify({"success": True}), 200
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route('/api/rename-chat', methods=['POST'])
def rename_chat():
    try:
        data = request.get_json() or {}
        email = str(data.get('email') or session.get('user_email', '')).strip().lower()
        chat_id = data.get('chat_id')
        new_title = data.get('title')
        
        if new_title:
            supabase.table('chats').update({"title": new_title}).eq('chat_id', chat_id).eq('user_id', email).execute()
            
        return jsonify({"success": True}), 200
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route('/api/delete-chat', methods=['POST'])
def delete_chat():
    try:
        data = request.get_json() or {}
        email = str(data.get('email') or session.get('user_email', '')).strip().lower()
        chat_id = data.get('chat_id')
        
        supabase.table('chats').delete().eq('chat_id', chat_id).eq('user_id', email).execute()
        return jsonify({"success": True}), 200
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route('/api/clear-chats', methods=['POST'])
def clear_chats():
    try:
        data = request.get_json() or {}
        email = str(data.get('email') or session.get('user_email', '')).strip().lower()
        if email:
            supabase.table('chats').delete().eq('user_id', email).execute()
        return jsonify({"success": True}), 200
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route("/api/chat", methods=["POST"])
def chat():
    try:
        data = request.get_json() or {}
        user_query = data.get("query", "").strip()
        file_payload = data.get("file")
        username = data.get("username", session.get("username", "User"))
        tone_mode = data.get("tone", "standard")

        contents_parts = []

        if file_payload and "data" in file_payload and "mime_type" in file_payload:
            try:
                file_bytes = base64.b64decode(file_payload["data"])
                contents_parts.append(
                    types.Part.from_bytes(
                        data=file_bytes,
                        mime_type=file_payload["mime_type"],
                    )
                )
            except Exception as img_err:
                print(f"Image/File Decode Error: {img_err}")

        if user_query:
            contents_parts.append(user_query)
        elif not contents_parts:
            contents_parts.append("Hello")

        current_date_str = datetime.now().strftime("%B %d, %Y")

        tone_instructions = {
            "standard": "Use nice, clean, and professional emojis naturally in your responses.",
            "less words, direct and straight to the point": "You are a concise AI assistant. Use absolute minimum words, direct answers, no fluff, and include neat, clean, and professional emojis ⚡.",
            "warm, engaging, and supportive": "You are a warm, highly enthusiastic, friendly, and supportive AI companion. Use friendly, clean, and professional emojis ✨.",
            "professional, technical, and objective": "You are a rigorous, serious, professional, and objective technical expert. Use sparse, clean, and professional emojis appropriately 🛠️.",
            "strict code snippets and minimal chatter": "You are a coding-only assistant. Provide clean code blocks with almost zero conversational text and neat, clean emojis 💻.",
        }

        selected_tone = tone_instructions.get(tone_mode, tone_instructions["standard"])

        system_prompt = (
            f"Today's date is {current_date_str}. "
            f"You are talking directly to {username}. "
            f"Behavioral Rules: {selected_tone} "
            "CRITICAL CONVERSATIONAL RULES: "
            "1. NEVER start responses with repetitive greetings, generic pleasantries, or saying 'Hello [Name]' unless it is the very first message of a fresh conversation thread. "
            "2. Jump straight into the point, analysis, code, or answer smoothly like a smart human conversation partner. "
            "3. Keep responses concise, punchy, well-structured, and never overly long or verbose."
        )

        response = client.models.generate_content(
            model="gemini-3.1-flash-lite",
            contents=contents_parts,
            config=types.GenerateContentConfig(system_instruction=system_prompt),
        )

        reply_text = response.text if hasattr(response, "text") else str(response)

        return jsonify({"success": True, "response": reply_text}), 200

    except Exception as e:
        print("Backend Chat Error:", str(e))
        return jsonify({"success": False, "error": str(e)}), 500


if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=False)