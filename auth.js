// Sistema de autenticación seguro con Supabase
class AuthManager {
  constructor() {
    this.supabaseUrl = 'https://sizbsnrpbfrkqqwidliw.supabase.co';
    this.supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNpemJzbnJwYmZya3Fxd2lkbGl3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTMyMDgxODcsImV4cCI6MjA2ODc4NDE4N30.3DQw5c8OBW3Svz-YnVwdeyNNorh8F2BYrqYkBfiBCF4';
    this.supabase = null;
    this.currentUser = null;
    this.init();
  }

  async init() {
    try {
      this.supabase = window.supabase.createClient(this.supabaseUrl, this.supabaseKey);
      
      // Verificar sesión existente
      const { data: { session }, error } = await this.supabase.auth.getSession();
      if (session && !error) {
        this.currentUser = session.user;
        this.setUserData(session.user);
        console.log('Sesión restaurada:', this.currentUser.email);
      }

      // Escuchar cambios de autenticación
      this.supabase.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_IN' && session) {
          this.currentUser = session.user;
          this.setUserData(session.user);
          console.log('Usuario autenticado:', session.user.email);
        } else if (event === 'SIGNED_OUT') {
          this.currentUser = null;
          this.clearUserData();
          console.log('Usuario desconectado');
        }
      });

    } catch (error) {
      console.error('Error inicializando AuthManager:', error);
    }
  }

  setUserData(user) {
    localStorage.setItem('b2b_user', user.email);
    localStorage.setItem('b2b_user_email', user.email);
    localStorage.setItem('b2b_user_nombre', user.user_metadata?.nombre || user.email);
    localStorage.setItem('b2b_user_foto', user.user_metadata?.foto || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.user_metadata?.nombre || user.email)}`);
  }

  clearUserData() {
    localStorage.removeItem('b2b_user');
    localStorage.removeItem('b2b_user_email');
    localStorage.removeItem('b2b_user_nombre');
    localStorage.removeItem('b2b_user_foto');
  }

  async signUp(email, password, nombre, foto = null) {
    try {
      const { data, error } = await this.supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            nombre: nombre,
            foto: foto
          }
        }
      });

      if (error) {
        throw error;
      }

      return { success: true, data };
    } catch (error) {
      console.error('Error en registro:', error);
      return { success: false, error: error.message };
    }
  }

  async signIn(email, password) {
    try {
      const { data, error } = await this.supabase.auth.signInWithPassword({
        email,
        password
      });

      if (error) {
        throw error;
      }

      return { success: true, data };
    } catch (error) {
      console.error('Error en login:', error);
      return { success: false, error: error.message };
    }
  }

  async signOut() {
    try {
      const { error } = await this.supabase.auth.signOut();
      if (error) {
        throw error;
      }
      return { success: true };
    } catch (error) {
      console.error('Error en logout:', error);
      return { success: false, error: error.message };
    }
  }

  async resetPassword(email) {
    try {
      const { error } = await this.supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + '/login.html'
      });

      if (error) {
        throw error;
      }

      return { success: true };
    } catch (error) {
      console.error('Error en reset password:', error);
      return { success: false, error: error.message };
    }
  }

  isAuthenticated() {
    return !!this.currentUser;
  }

  getCurrentUser() {
    return this.currentUser;
  }

  // Crear usuarios predefinidos (solo para desarrollo)
  async createDefaultUsers() {
    const defaultUsers = [
      {
        email: 'severinolaura.23@gmail.com',
        password: 'Lauchi123!',
        nombre: 'Laura Severino',
        foto: 'Lauchi.jpeg'
      },
      {
        email: 'salem@chusmas.com',
        password: 'Zuzu123!',
        nombre: 'Nati & Cato',
        foto: 'https://ui-avatars.com/api/?name=Nati+Cato'
      },
      {
        email: 'matidarin@gmail.com',
        password: 'Supervisor123!',
        nombre: 'Supervisor',
        foto: 'https://ui-avatars.com/api/?name=Supervisor'
      }
    ];

    for (const user of defaultUsers) {
      try {
        const result = await this.signUp(user.email, user.password, user.nombre, user.foto);
        if (result.success) {
          console.log(`Usuario creado: ${user.email}`);
        } else {
          console.log(`Usuario ya existe: ${user.email}`);
        }
      } catch (error) {
        console.log(`Error creando usuario ${user.email}:`, error.message);
      }
    }
  }
}

// Exportar para uso global
window.AuthManager = AuthManager; 