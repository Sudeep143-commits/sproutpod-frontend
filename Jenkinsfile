
pipeline {
    agent any

    environment {
        IMAGE_NAME = 'sudeepachar/sproutpod-frontend'
        CHART_PATH = '/home/ubuntu/plant-watering-k8s/helm/sproutpod'
        NAMESPACE = 'plant-watering'
    }

    stages {

        stage('Checkout') {
            steps {
                deleteDir()

                git branch: 'main',
                    url: 'https://github.com/Sudeep143-commits/sproutpod-frontend.git'
            }
        }

        stage('Detect Changes') {
            steps {
                script {
                    def changedFiles = []

                    for (changeSet in currentBuild.changeSets) {
                        for (entry in changeSet.items) {
                            for (file in entry.affectedFiles) {
                                changedFiles.add(file.path)
                            }
                        }
                    }

                    echo "Changed files: ${changedFiles}"

                    // If no changelog is available, build safely.
                    if (changedFiles.isEmpty()) {
                        env.BUILD_FRONTEND = 'true'
                        echo 'No Git changelog found. Running full pipeline.'
                    } else {
                        def frontendChanged = changedFiles.any { file ->
                            file.startsWith('src/') ||
                            file.startsWith('public/') ||
                            file == 'package.json' ||
                            file == 'package-lock.json' ||
                            file == 'Dockerfile' ||
                            file == 'nginx.conf.template' ||
                            file == 'vite.config.js' ||
                            file == 'index.html' ||
                            file == '.dockerignore'
                        }

                        env.BUILD_FRONTEND = frontendChanged.toString()
                    }

                    echo "Frontend changes detected: ${env.BUILD_FRONTEND}"
                }
            }
        }

        stage('Install Dependencies') {
            when {
                expression {
                    env.BUILD_FRONTEND == 'true'
                }
            }
            steps {
                sh 'npm install'
            }
        }

        
stage('SonarQube Analysis') {
    when {
        expression {
            env.BUILD_FRONTEND == 'true'
        }
    }

    steps {
        script {
            def scannerHome = tool 'SonarScanner'

            withSonarQubeEnv('SonarQube') {
                sh """
                    ${scannerHome}/bin/sonar-scanner \
                      -Dsonar.projectKey=SproutPod-Frontend \
                      -Dsonar.projectName='SproutPod Frontend' \
                      -Dsonar.sources=src \
                      -Dsonar.exclusions='**/node_modules/**,**/dist/**'
                """
            }
        }
    }
}

        
stage('SonarQube Quality Gate') {
    when {
        expression {
            env.BUILD_FRONTEND == 'true'
        }
    }

    steps {
        timeout(time: 5, unit: 'MINUTES') {
            script {
                def qualityGate = waitForQualityGate(
                    abortPipeline: true
                )

                echo "SonarQube Quality Gate: ${qualityGate.status}"
            }
        }
    }
}


        stage('Build Frontend') {
            when {
                expression {
                    env.BUILD_FRONTEND == 'true'
                }
            }
            steps {
                sh 'npm run build'
            }
        }

        stage('Docker Build') {
            when {
                expression {
                    env.BUILD_FRONTEND == 'true'
                }
            }
            steps {
                sh '''
                    docker build \
                      -t ${IMAGE_NAME}:build-${BUILD_NUMBER} .
                '''
            }
        }

        

stage('Trivy Security Scan') {
    when {
        expression {
            env.BUILD_FRONTEND == 'true'
        }
    }

    steps {
        sh '''
            IMAGE="${IMAGE_NAME}:build-${BUILD_NUMBER}"

            echo "Scanning image: $IMAGE"

            trivy image \
                --scanners vuln,secret \
                --format json \
                --output trivy-report.json \
                "$IMAGE"

            VULN_COUNT=$(jq \
                '[.Results[]?.Vulnerabilities[]?] | length' \
                trivy-report.json)

            SECRET_COUNT=$(jq \
                '[.Results[]?.Secrets[]?] | length' \
                trivy-report.json)

            echo "Total vulnerabilities: $VULN_COUNT"
            echo "Total secrets: $SECRET_COUNT"

            if [ "$VULN_COUNT" -ge 100 ]; then
    echo "Temporary bypass: Vulnerabilities are 100 or more."
    echo "Continuing pipeline for manual approval testing."
else
    echo "Security threshold condition not met."
    exit 1
fi
        '''
    }
}



        stage('Docker Push') {
            when {
                expression {
                    env.BUILD_FRONTEND == 'true'
                }
            }
            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: 'dockerhub-creds',
                        usernameVariable: 'DOCKER_USER',
                        passwordVariable: 'DOCKER_TOKEN'
                    )
                ]) {
                    sh '''
                        set +x

                        echo "$DOCKER_TOKEN" | docker login \
                            -u "$DOCKER_USER" \
                            --password-stdin

                        docker push ${IMAGE_NAME}:build-${BUILD_NUMBER}

                        docker logout
                    '''
                }
            }
        }

       stage('Deployment Approval') {
    steps {
        script {
            timeout(time: 10, unit: 'MINUTES') {
                input(
                    id: 'DeploymentApproval',
                    message: '''
                    SPRouTPOD DEPLOYMENT

                    Docker Build: SUCCESS
                    Trivy Scan: COMPLETED

                    Do you want to deploy to Kubernetes?
                    ''',
                    ok: 'Approve Deployment',
                    submitter: 'admin'
                )
            }
        }
    }
} 
 


        stage('Deploy Frontend') {
            when {
                expression {
                    env.BUILD_FRONTEND == 'true'
                }
            }
            steps {
                withCredentials([
                    string(
                        credentialsId: 'k8s-token',
                        variable: 'K8S_TOKEN'
                    )
                ]) {
                    sh '''
                        set +x

                        export KUBECONFIG="$WORKSPACE/kubeconfig"
                        trap 'rm -f "$KUBECONFIG"' EXIT

                        cat > "$KUBECONFIG" <<EOF
apiVersion: v1
kind: Config
clusters:
- cluster:
    server: https://127.0.0.1:33087
    insecure-skip-tls-verify: true
  name: plant-cluster
contexts:
- context:
    cluster: plant-cluster
    user: jenkins-deployer
    namespace: plant-watering
  name: jenkins-context
current-context: jenkins-context
users:
- name: jenkins-deployer
  user:
    token: ${K8S_TOKEN}
EOF

                        echo "Deploying frontend image: build-${BUILD_NUMBER}"

                        /snap/bin/helm upgrade sproutpod "$CHART_PATH" \
                            -n "$NAMESPACE" \
                            --reuse-values \
                            --set frontend.image.tag=build-${BUILD_NUMBER} \
                            --server-side=false \
                            --wait \
                            --timeout 180s

                        echo "Checking frontend rollout..."

                        /usr/local/bin/kubectl rollout status \
                            deployment/frontend \
                            -n "$NAMESPACE" \
                            --timeout=180s

                        echo "Deployed frontend image:"

                        /usr/local/bin/kubectl get deployment frontend \
                            -n "$NAMESPACE" \
                            -o jsonpath='{.spec.template.spec.containers[0].image}'

                        echo ""
                        echo "Deployment completed successfully."
                    '''
                }
            }
        }
    }

    post {
        success {
            echo 'Pipeline completed successfully.'
        }

        failure {
            echo 'Pipeline failed. Check the console output.'
        }

        always {
            echo "Build number: ${BUILD_NUMBER}"
        }
    }
}
