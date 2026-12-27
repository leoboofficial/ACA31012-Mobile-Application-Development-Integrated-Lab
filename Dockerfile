FROM eclipse-temurin:17-jdk-jammy

# Create non-root sandbox execution user
RUN useradd -m -s /bin/bash sandbox

# Install Node.js 22 LTS, XML validator (libxml2-utils), and unzip for Kotlin
RUN apt-get update && apt-get install -y curl unzip libxml2-utils && \
    curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && \
    apt-get install -y nodejs && \
    rm -rf /var/lib/apt/lists/*

# Ensure JDK tools (java, javac, jar) are always on standard PATH even under su/non-login shells
RUN ln -sf /opt/java/openjdk/bin/java /usr/local/bin/java && \
    ln -sf /opt/java/openjdk/bin/javac /usr/local/bin/javac && \
    ln -sf /opt/java/openjdk/bin/jar /usr/local/bin/jar

# Install Kotlin Compiler (kotlinc) for Android Kotlin Activities & Fragments
ARG KOTLIN_VERSION=2.0.21
RUN curl -fsSL "https://github.com/JetBrains/kotlin/releases/download/v${KOTLIN_VERSION}/kotlin-compiler-${KOTLIN_VERSION}.zip" -o /tmp/kotlin.zip && \
    unzip -q /tmp/kotlin.zip -d /opt && \
    ln -sf /opt/kotlinc/bin/kotlinc /usr/local/bin/kotlinc && \
    ln -sf /opt/kotlinc/bin/kotlin /usr/local/bin/kotlin && \
    rm -f /tmp/kotlin.zip

WORKDIR /app

# Copy files from the build context
COPY . .

# Universal context handler:
# If built from repository root (Root Directory was left blank on Render),
# promote java-runner files directly to /app
RUN if [ -d "java-runner" ]; then \
      cp -rf java-runner/* /app/; \
    fi

# Clean install of runtime dependencies (cors, express, @supabase/supabase-js)
RUN npm install --omit=dev --no-audit --no-fund

# Ensure sandbox user has full access to temporary execution workspaces
RUN chown -R sandbox:sandbox /tmp && chmod 777 /tmp

# Build-time assertion: verify server.js is ready at /app/server.js
RUN test -f /app/server.js || (echo "FATAL: /app/server.js missing" && exit 1)

EXPOSE 3000

CMD ["node", "server.js"]
